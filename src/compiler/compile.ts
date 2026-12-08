import type { Brief, Conflict, Diagnostic, Pack } from '../contract/schemas';
import { tryAssertEvidence, type EvidenceSource } from '../engine/evidence-guard';

export function compile(pack: Pack, diagnostics: Diagnostic[], conflicts: Conflict[] = [], source?: EvidenceSource): Brief {
  const conflicted = new Set(conflicts.map(conflict => conflict.slot));
  const fields: Brief['fields'] = pack.slots.filter(s => !s.advisory).map(slot => {
    if (conflicted.has(slot.id)) return { slot: slot.id, status: 'unresolved', value: 'To be confirmed', evidenceIds: [] };
    const evidence = diagnostics.filter(d => {
      if (d.slot !== slot.id || d.status !== 'ok' || !d.quote) return false;
      if (!source) return true;
      return Boolean(tryAssertEvidence(source, { sourceId: source.id, quote: d.quote }));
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
