import type { Conflict, Diagnostic, Pack } from '../contract/schemas';

function normalizedValue(text: string): string {
  return text.trim().toLocaleLowerCase('en-US').replace(/\s+/g, ' ');
}

export function detectConflicts(pack: Pack, diagnostics: Diagnostic[]): Conflict[] {
  const requiredSlots = new Set(pack.slots.filter(slot => !slot.advisory).map(slot => slot.id));
  const bySlot = new Map<string, Diagnostic[]>();

  for (const diagnostic of diagnostics) {
    if (diagnostic.status !== 'ok' || !diagnostic.slot || !diagnostic.quote || !requiredSlots.has(diagnostic.slot)) continue;
    const evidence = bySlot.get(diagnostic.slot) ?? [];
    evidence.push(diagnostic);
    bySlot.set(diagnostic.slot, evidence);
  }

  return [...bySlot.entries()].flatMap(([slot, evidence]) => {
    const values = new Set(evidence.map(item => normalizedValue(item.quote!.text)));
    if (values.size < 2) return [];
    return [{
      id: `conflict:${slot}`,
      slot,
      evidence: [...evidence]
        .sort((a, b) => a.quote!.start - b.quote!.start || a.id.localeCompare(b.id))
        .map(item => ({ diagnosticId: item.id, quote: item.quote! })),
    }];
  }).sort((a, b) => a.slot.localeCompare(b.slot));
}
