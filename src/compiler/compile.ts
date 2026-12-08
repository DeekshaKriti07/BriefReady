import type { Brief, Conflict, Diagnostic, Pack } from '../contract/schemas';
import { tryAssertEvidence, type EvidenceSource } from '../engine/evidence-guard';

export function compile(
  pack: Pack,
  diagnostics: Diagnostic[],
  conflicts: Conflict[] = [],
  sourceOrSources?: EvidenceSource | readonly EvidenceSource[],
): Brief {
  const conflicted = new Set(conflicts.map(conflict => conflict.slot));
  const sourceList = Array.isArray(sourceOrSources) ? sourceOrSources : sourceOrSources ? [sourceOrSources] : [];
  const sourceMap = new Map(sourceList.map(s => [s.id, s]));
  const defaultSource = sourceList[0];

  const fields: Brief['fields'] = pack.slots.filter(s => !s.advisory).map(slot => {
    if (conflicted.has(slot.id)) return { slot: slot.id, status: 'unresolved', value: 'To be confirmed', evidenceIds: [] };
    const evidence = diagnostics.filter(d => {
      if (d.slot !== slot.id || d.status !== 'ok' || !d.quote) return false;
      if (!sourceList.length) return true;
      const src = (d.sourceId ? sourceMap.get(d.sourceId) : undefined) ?? defaultSource;
      if (!src) return false;
      return Boolean(tryAssertEvidence(src, { sourceId: src.id, quote: d.quote }));
    });
    if (!evidence.length) return { slot: slot.id, status: 'unresolved', value: 'To be confirmed', evidenceIds: [] };
    if (slot.id === 'features' && evidence.length > 1) {
      return {
        slot: slot.id,
        status: 'settled',
        value: evidence.map(e => e.quote!.text).join(', '),
        evidenceIds: evidence.map(e => e.id),
      };
    }
    return { slot: slot.id, status: 'settled', value: evidence[0]!.quote!.text, evidenceIds: [evidence[0]!.id] };
  });
  return {
    fields,
    checklist: fields.filter(f => f.status === 'settled').map(f => ({ text: f.value, evidenceIds: f.evidenceIds })),
  };
}
