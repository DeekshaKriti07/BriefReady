import type { Conflict, Diagnostic, Pack } from '../contract/schemas';
import { words } from './text';

function normalizedValue(pack: Pack, diagnostic: Diagnostic): string {
  const tokens = words(diagnostic.quote!.text);
  const pattern = pack.rules.find(rule => rule.id === diagnostic.ruleId)?.pattern;
  if (pattern?.type === 'number+noun') {
    const number = tokens.findIndex((token, index) => /^\d+$/.test(token) && pattern.nouns.includes(tokens[index + 1] ?? ''));
    if (number >= 0) return `${tokens[number]} ${tokens[number + 1]}`;
  }
  if (pattern?.type === 'date') {
    const month = tokens.findIndex(token => pattern.months.includes(token));
    if (month > 0 && /^\d+$/.test(tokens[month - 1] ?? '')) {
      const year = /^\d{4}$/.test(tokens[month + 1] ?? '') ? ` ${tokens[month + 1]}` : '';
      return `${tokens[month - 1]} ${tokens[month]}${year}`;
    }
    const relative = pattern.relativeTerms.map(term => words(term).join(' ')).find(term => tokens.join(' ').includes(term));
    if (relative) return relative;
  }
  return diagnostic.quote!.text.trim().toLocaleLowerCase('en-US').replace(/\s+/g, ' ');
}

export function detectConflicts(pack: Pack, diagnostics: Diagnostic[]): Conflict[] {
  const requiredSlots = new Set(pack.slots.filter(slot => !slot.advisory).map(slot => slot.id));
  const positiveRules = new Set(pack.rules.filter(rule => rule.status === 'ok').map(rule => rule.id));
  const bySlot = new Map<string, Diagnostic[]>();

  for (const diagnostic of diagnostics) {
    if (diagnostic.status === 'error' || !positiveRules.has(diagnostic.ruleId) || !diagnostic.slot || !diagnostic.quote || !requiredSlots.has(diagnostic.slot)) continue;
    const evidence = bySlot.get(diagnostic.slot) ?? [];
    evidence.push(diagnostic);
    bySlot.set(diagnostic.slot, evidence);
  }

  return [...bySlot.entries()].flatMap(([slot, evidence]) => {
    const values = new Set(evidence.map(item => normalizedValue(pack, item)));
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
