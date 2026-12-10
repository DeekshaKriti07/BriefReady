import type { Conflict, Diagnostic, Pack, SourceRecord } from '../contract/schemas';
import { words } from './text';

const monthNumber: Record<string, string> = {
  jan: '01', january: '01', feb: '02', february: '02', mar: '03', march: '03', apr: '04', april: '04', may: '05', jun: '06', june: '06',
  jul: '07', july: '07', aug: '08', august: '08', sep: '09', september: '09', oct: '10', october: '10', nov: '11', november: '11', dec: '12', december: '12',
};
function integerKey(token: string): string { return token.replace(/^0+(?=\d)/, ''); }

export function canonicalComparisonKey(pack: Pack, diagnostic: Diagnostic): string | undefined {
  if (!diagnostic.quote || !diagnostic.slot) return undefined;
  if (diagnostic.canonicalValue) {
    if (diagnostic.slot === 'budget') {
      return `budget:${diagnostic.currency ?? 'UNKNOWN'}:${diagnostic.canonicalValue}`;
    }
    return `${diagnostic.slot}:${diagnostic.canonicalValue}`;
  }
  const tokens = words(diagnostic.quote.text);
  const pattern = pack.rules.find(rule => rule.id === diagnostic.ruleId)?.pattern;
  if (diagnostic.slot === 'budget') {
    const numToken = tokens.find(t => /^\d+k?$/.test(t));
    if (numToken) {
      const amount = numToken.endsWith('k') ? String(Number(numToken.slice(0, -1)) * 1000) : integerKey(numToken);
      const currency = tokens.includes('₹') || tokens.includes('inr') || tokens.includes('rupees')
        ? 'INR'
        : tokens.includes('$') || tokens.includes('usd') || tokens.includes('dollars')
          ? 'USD'
          : tokens.includes('€') || tokens.includes('eur')
            ? 'EUR'
            : tokens.includes('£') || tokens.includes('gbp') || tokens.includes('pounds')
              ? 'GBP'
              : 'UNKNOWN';
      return `budget:${currency}:${amount}`;
    }
  }
  if (pattern?.type === 'number+noun') {
    const number = tokens.findIndex((token, index) => /^\d+$/.test(token) && pattern.nouns.includes(tokens[index + 1] ?? ''));
    if (number >= 0) return `${diagnostic.slot}:${integerKey(tokens[number]!)}`;
  }
  if (pattern?.type === 'date') {
    const month = tokens.findIndex(token => pattern.months.includes(token));
    if (month > 0 && /^\d+$/.test(tokens[month - 1] ?? '')) {
      const year = /^\d{4}$/.test(tokens[month + 1] ?? '') ? tokens[month + 1] : '?';
      return `${diagnostic.slot}:${monthNumber[tokens[month]!] ?? tokens[month]}:${integerKey(tokens[month - 1]!)}:${year}`;
    }
    const relative = pattern.relativeTerms.map(term => words(term).join(' ')).find(term => tokens.join(' ').includes(term));
    if (relative) return `${diagnostic.slot}:relative:${relative}`;
  }
  return `${diagnostic.slot}:${diagnostic.quote.text.trim().toLocaleLowerCase('en-US').replace(/\s+/g, ' ')}`;
}

export function detectConflicts(pack: Pack, diagnostics: Diagnostic[], sources?: readonly SourceRecord[]): Conflict[] {
  const sourceMap = sources ? new Map(sources.map(s => [s.id, s])) : undefined;
  const mapEvidence = (item: Diagnostic) => {
    const src = item.sourceId ? sourceMap?.get(item.sourceId) : undefined;
    return {
      diagnosticId: item.id,
      ...(item.sourceId ? { sourceId: item.sourceId } : {}),
      ...(src ? { sourceRole: src.role, ...(src.filename ? { filename: src.filename } : {}) } : {}),
      quote: item.quote!,
    };
  };
  const requiredSlots = new Set(pack.slots.filter(slot => !slot.advisory).map(slot => slot.id));
  const positiveRules = new Set(pack.rules.filter(rule => rule.status === 'ok').map(rule => rule.id));
  const additiveRules = new Set(pack.rules.filter(rule => rule.pattern?.type === 'list').map(rule => rule.id));
  const bySlot = new Map<string, Diagnostic[]>();

  for (const diagnostic of diagnostics) {
    if (diagnostic.status === 'error' || diagnostic.polarity === 'negated' || (!positiveRules.has(diagnostic.ruleId) && diagnostic.slot !== 'contentOwner') || (additiveRules.has(diagnostic.ruleId) && diagnostic.slot !== 'contentOwner') || !diagnostic.slot || !diagnostic.quote || (!requiredSlots.has(diagnostic.slot) && diagnostic.slot !== 'contentOwner')) continue;
    // Features are additive unless directly negated on the same feature target (handled below).
    if (diagnostic.slot === 'features') continue;
    const evidence = bySlot.get(diagnostic.slot) ?? [];
    evidence.push(diagnostic);
    bySlot.set(diagnostic.slot, evidence);
  }

  const conflicts: Conflict[] = [...bySlot.entries()].flatMap(([slot, evidence]) => {
    const values = new Set(evidence.map(item => canonicalComparisonKey(pack, item)));
    if (values.size < 2) return [];
    return [{
      id: `conflict:${slot}`,
      slot,
      evidence: [...evidence]
        .sort((a, b) => a.quote!.start - b.quote!.start || (a.sourceId ?? '').localeCompare(b.sourceId ?? '') || a.id.localeCompare(b.id))
        .map(mapEvidence),
    }];
  });

  // Feature polarity conflict: positive feature vs negated feature for the same target (e.g. "blog" vs "do not include a blog")
  const featureNegated = diagnostics.filter(d => d.slot === 'features' && d.polarity === 'negated' && d.quote);
  const featurePositive = diagnostics.filter(d => d.slot === 'features' && d.status === 'ok' && d.polarity !== 'negated' && d.quote);
  if (featureNegated.length && featurePositive.length) {
    for (const neg of featureNegated) {
      const target = (neg.canonicalValue ?? neg.quote!.text.toLowerCase().replace(/^(?:we\s+)?(?:do\s+not|don't|no)\s+(?:need|want|include|add)?\s*(?:a|an|the)?\s*/i, '')).replace(/^negated:/, '').trim();
      if (!target) continue;
      const pos = featurePositive.find(p => p.quote!.text.toLowerCase().includes(target) || (p.canonicalValue ?? '').includes(target));
      if (pos) {
        conflicts.push({
          id: 'conflict:features',
          slot: 'features',
          evidence: [pos, neg]
            .sort((a, b) => a.quote!.start - b.quote!.start || (a.sourceId ?? '').localeCompare(b.sourceId ?? ''))
            .map(mapEvidence),
        });
        break;
      }
    }
  }

  return conflicts.sort((a, b) => a.slot.localeCompare(b.slot));
}
