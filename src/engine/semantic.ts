import type { Pack } from '../contract/schemas';
import { tokenize } from './text';
import type { Segment, Token } from './text';

export interface SemanticHit {
  ruleId: string;
  slot: string;
  status: 'ok' | 'warning';
  start: number;
  end: number;
  coverageStart?: number;
  coverageEnd?: number;
  polarity?: 'negated' | 'hedged';
  canonicalValue?: string;
  currency?: string;
  constraint?: string;
  relative?: boolean;
  trace: string[];
}

const ONES: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

const MONTHS: Record<string, string> = {
  jan: '01', january: '01', feb: '02', february: '02', mar: '03', march: '03',
  apr: '04', april: '04', may: '05', jun: '06', june: '06',
  jul: '07', july: '07', aug: '08', august: '08', sep: '09', sept: '09', september: '09',
  oct: '10', october: '10', nov: '11', november: '11', dec: '12', december: '12',
};

export const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'then', 'so', 'yet', 'nor',
  ...'with without for of in on at to from by as into about'.split(' '),
  'which', 'that', 'who', 'whom', 'whose', 'where', 'when', 'what', 'how',
  'i', 'we', 'you', 'they', 'he', 'she', 'it', 'me', 'us', 'them', 'my', 'our', 'your', 'their', 'this', 'these', 'those',
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'am', 'have', 'has', 'had', 'do', 'does', 'did',
  'will', 'would', 'shall', 'should', 'can', 'could', 'may', 'might', 'must',
  'used', 'use', 'need', 'needs', 'needed', 'want', 'wants', 'wanted', 'require', 'requires', 'required',
  'build', 'create', 'make', 'design', 'develop', 'launch', 'completed', 'complete', 'ready',
]);

const HEDGE_WORDS = new Set([
  'maybe', 'possibly', 'probably', 'approximately', 'around', 'roughly', 'about',
  'ideally', 'could', 'might', 'perhaps', 'unsure', 'tbd', 'etc',
]);

const NEGATION_WORDS = new Set([
  'no', 'not', "don't", 'dont', 'without', 'exclude', 'excluding', 'except', 'never',
]);

export function parseNumberWordOrDigit(tokens: Token[], index: number): { value: number; endIndex: number } | undefined {
  const t = tokens[index];
  if (!t) return undefined;
  const clean = t.lower.replace(/,/g, '');
  if (/^\d+(?:\.\d+)?$/.test(clean)) {
    return { value: Number(clean), endIndex: index };
  }
  if (t.lower in ONES) {
    return { value: ONES[t.lower]!, endIndex: index };
  }
  if (t.lower in TENS) {
    const base = TENS[t.lower]!;
    const next = tokens[index + 1];
    if (next && next.lower in ONES && ONES[next.lower]! < 10) {
      return { value: base + ONES[next.lower]!, endIndex: index + 1 };
    }
    return { value: base, endIndex: index };
  }
  if (t.lower === 'hundred') return { value: 100, endIndex: index };
  if (t.lower === 'one' && tokens[index + 1]?.lower === 'hundred') return { value: 100, endIndex: index + 1 };
  if (t.lower.includes('-')) {
    const parts = t.lower.split('-');
    if (parts.length === 2 && parts[0]! in TENS && parts[1]! in ONES && ONES[parts[1]!]! < 10) {
      return { value: TENS[parts[0]!]! + ONES[parts[1]!]!, endIndex: index };
    }
  }
  return undefined;
}

function hasHedgeNear(tokens: Token[], startIdx: number, endIdx: number): boolean {
  const lo = Math.max(0, startIdx - 3);
  const hi = Math.min(tokens.length - 1, endIdx + 2);
  for (let i = lo; i <= hi; i++) {
    const cur = tokens[i]?.lower ?? '';
    if (HEDGE_WORDS.has(cur)) return true;
    if (cur === 'might' && tokens[i + 1]?.lower === 'be') return true;
    if (cur === 'not' && tokens[i + 1]?.lower === 'sure') return true;
  }
  return false;
}

function hasNegationBefore(tokens: Token[], startIdx: number): boolean {
  const lo = Math.max(0, startIdx - 3);
  for (let i = lo; i < startIdx; i++) {
    const cur = tokens[i]?.lower ?? '';
    if (NEGATION_WORDS.has(cur)) return true;
    if (cur === 'do' && tokens[i + 1]?.lower === 'not') return true;
    if (cur === 'must' && tokens[i + 1]?.lower === 'not') return true;
  }
  return false;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function extractDeliverables(tokens: Token[], pack: Pack): SemanticHit[] {
  const hits: SemanticHit[] = [];
  const headWords = new Set(['website', 'site', 'webpage', 'web-page', 'portal', ...(pack.id === 'general' ? ['app', 'application', 'video', 'campaign', 'report', 'dashboard', 'branding', 'brand', 'event', 'workshop', 'package', 'production', 'engagement', 'audit', 'prototype', 'planning'] : [])]);
  const twoWordHeads = [
    ['web', 'app'],
    ['web', 'application'],
    ['landing', 'page'],
    ...(pack.id === 'general' ? [['mobile', 'app'], ['mobile', 'application'], ['brand', 'identity'], ['branding', 'package'], ['video', 'production'], ['analytics', 'dashboard'], ['analytics', 'project'], ['data', 'project'], ['consulting', 'engagement'], ['event', 'planning'], ['research', 'report'], ['marketing', 'campaign'], ['training', 'workshop'], ['product', 'design']] : []),
  ];
  const styleWords = new Set(
    pack.rules.filter(r => r.status === 'warning').flatMap(r => [
      ...(r.pattern?.type === 'phrase' ? r.pattern.tokens : []),
      ...(r.alternatives?.flat() ?? []),
    ]),
  );
  const blockedModifiers = new Set([
    ...STOP_WORDS, ...HEDGE_WORDS, ...NEGATION_WORDS, ...styleWords,
    ...Object.keys(ONES), ...Object.keys(TENS), 'hundred',
    'modern', 'clean', 'simple', 'fast', 'new', 'custom', 'professional', 'responsive',
  ]);

  for (let i = 0; i < tokens.length; i++) {
    let headEnd = -1;
    for (const pair of twoWordHeads) {
      if (tokens[i]?.lower === pair[0] && tokens[i + 1]?.lower === pair[1]) {
        headEnd = i + 1;
        break;
      }
    }
    if (headEnd === -1 && headWords.has(tokens[i]!.lower)) {
      headEnd = i;
    }
    if (headEnd === -1) continue;

    // Avoid matching "this website is 25k" as a second deliverable when preceded by "for this" / "this"
    if (tokens[i - 1]?.lower === 'this' && (tokens[i - 2]?.lower === 'for' || tokens[i - 2]?.lower === 'of')) {
      continue;
    }

    let firstMod = i;
    for (let j = i - 1; j >= Math.max(0, i - 3); j--) {
      const tok = tokens[j]!;
      if (blockedModifiers.has(tok.lower) || /[^\p{Script=Latin}\p{M}'’-]/u.test(tok.text) || /^\d/.test(tok.lower) || tok.lower.endsWith('-page') || tok.lower === ',') break;
      firstMod = j;
    }
    const startTok = tokens[firstMod]!;
    const endTok = tokens[headEnd]!;
    hits.push({
      ruleId: 'BR-101',
      slot: 'deliverable',
      status: 'ok',
      start: startTok.start,
      end: endTok.end,
      canonicalValue: tokens.slice(firstMod, headEnd + 1).map(t => t.lower).join(' '),
      trace: [`BR-101: deliverable noun phrase match`, `Source span [${startTok.start}, ${endTok.end}) in UTF-16 code units`],
    });
    i = headEnd;
  }
  return hits;
}

function extractPages(tokens: Token[], clause: Segment): SemanticHit[] {
  const ranges = [...clause.text.matchAll(/\b\d+\s*(?:to|[-–—])\s*\d+\s+pages?\b/gi)];
  const hits: SemanticHit[] = ranges.map(match => ({
    ruleId: 'BR-303',
    slot: 'pages',
    status: 'warning',
    polarity: 'hedged',
    start: clause.start + match.index,
    end: clause.start + match.index + match[0].length,
    trace: ['BR-303: page count range requires clarification'],
  }));

  // 1. Hyphenated N-page / word-page (e.g. "5-page", "five-page", "one-page", "twenty-page")
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]!;
    if (hits.some(hit => hit.status === 'warning' &&
      tok.start >= hit.start && tok.end <= hit.end)) continue;
    const m = tok.lower.match(/^([a-z0-9-]+)-page$/);
    if (m) {
      const numPart = m[1]!;
      const parsed = /^\d+$/.test(numPart)
        ? Number(numPart)
        : numPart in ONES
          ? ONES[numPart]
          : numPart in TENS
            ? TENS[numPart]
            : undefined;
      if (parsed !== undefined && parsed > 0) {
        const hedged = hasHedgeNear(tokens, i, i);
        const negated = hasNegationBefore(tokens, i);
        if (negated) continue;
        hits.push({
          ruleId: 'BR-303',
          slot: 'pages',
          status: hedged ? 'warning' : 'ok',
          start: tok.start,
          end: tok.end,
          canonicalValue: String(parsed),
          ...(hedged ? { polarity: 'hedged' as const } : {}),
          trace: [`BR-303: hyphenated page count (${parsed})`, `Source span [${tok.start}, ${tok.end}) in UTF-16 code units`],
        });
      }
    }

    // 2. Number / number-word + "page" / "pages" (including "five pages, not eight")
    const num = parseNumberWordOrDigit(tokens, i);
    if (num && ['page', 'pages'].includes(tokens[num.endIndex + 1]?.lower ?? '')) {
      const nounIdx = num.endIndex + 1;
      if (hasNegationBefore(tokens, i)) continue;
      // Check "3 or 4 pages"
      if (tokens[i + 1]?.lower === 'or') continue;
      if (tokens[i - 1]?.lower === 'or') {
        const prevNum = parseNumberWordOrDigit(tokens, i - 2);
        if (prevNum) {
          hits.push({
            ruleId: 'BR-303',
            slot: 'pages',
            status: 'warning',
            polarity: 'hedged',
            start: tokens[i - 2]!.start,
            end: tokens[nounIdx]!.end,
            canonicalValue: `${prevNum.value}|${num.value}`,
            trace: ['BR-303: alternative page count range', `Source span [${tokens[i - 2]!.start}, ${tokens[nounIdx]!.end}) in UTF-16 code units`],
          });
          i = nounIdx;
          continue;
        }
      }
      const hedged = hasHedgeNear(tokens, i, nounIdx);
      let endTok = tokens[nounIdx]!;
      if (tokens[nounIdx + 1]?.lower === ':' && clause.text.length > 0) {
        endTok = tokens[tokens.length - 1]!;
      }
      hits.push({
        ruleId: 'BR-303',
        slot: 'pages',
        status: hedged ? 'warning' : 'ok',
        start: tokens[i]!.start,
        end: endTok.end,
        canonicalValue: String(num.value),
        ...(hedged ? { polarity: 'hedged' as const } : {}),
        trace: [`BR-303: semantic page count (${num.value})`, `Source span [${tokens[i]!.start}, ${endTok.end}) in UTF-16 code units`],
      });
      i = nounIdx;
      continue;
    }
  }

  // 3. Named page list ending in "pages" (e.g. "home, about, services, blog and contact pages")
  if (hits.length === 0) {
    const pagesIdx = tokens.findIndex(t => t.lower === 'pages');
    if (pagesIdx > 0) {
      const before = tokens.slice(0, pagesIdx);
      const commaOrAndCount = before.filter(t => t.lower === ',' || t.lower === 'and').length;
      if (commaOrAndCount >= 1) {
        const items = before.filter(t => !['the', 'a', 'an', ',', 'and', 'with', 'including'].includes(t.lower));
        if (items.length >= 2) {
          const firstTok = items[0]!;
          const lastTok = tokens[pagesIdx]!;
          hits.push({
            ruleId: 'BR-303',
            slot: 'pages',
            status: 'ok',
            start: firstTok.start,
            end: lastTok.end,
            canonicalValue: String(items.length),
            trace: [`BR-303: coordinated page list (${items.length} pages)`, `Source span [${firstTok.start}, ${lastTok.end}) in UTF-16 code units`],
          });
        }
      }
    }
  }

  return hits;
}

function extractDeadlines(tokens: Token[], hasReferenceDate: boolean): SemanticHit[] {
  const hits: SemanticHit[] = [];
  const beforeCues = ['before'];
  const byCues = ['by', 'until'];
  const onCues = ['on', 'is'];
  const afterCues = ['after'];
  const leadVerbs = new Set(['completed', 'complete', 'ready', 'needed', 'need', 'launch', 'due', 'deadline', 'must', 'be', 'to', 'no', 'later', 'than']);

  const findIntroStart = (dateIdx: number): { startIdx: number; constraint: string } => {
    let startIdx = dateIdx;
    let constraint = 'by';
    for (let j = dateIdx - 1; j >= Math.max(0, dateIdx - 5); j--) {
      const w = tokens[j]!.lower;
      if (w === 'than' && tokens[j - 1]?.lower === 'later' && tokens[j - 2]?.lower === 'no') {
        constraint = 'no later than';
        startIdx = j - 2;
        j -= 2;
        continue;
      }
      if (beforeCues.includes(w)) { constraint = 'before'; startIdx = j; }
      else if (afterCues.includes(w)) { constraint = 'after'; startIdx = j; }
      else if (byCues.includes(w)) { constraint = 'by'; startIdx = j; }
      else if (onCues.includes(w)) { constraint = 'on'; startIdx = j; }
      else if (leadVerbs.has(w)) { startIdx = j; }
      else break;
    }
    while (startIdx < dateIdx && ['to', 'be', 'is'].includes(tokens[startIdx]!.lower)) startIdx++;
    return { startIdx, constraint };
  };

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]!;
    // DD/MM/YYYY or DD-MM-YYYY (locale-safe: if both <= 12 and unequal, mark ambiguous)
    const dmy = tok.text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
    if (dmy) {
      const d = Number(dmy[1]), m = Number(dmy[2]), y = Number(dmy[3]);
      if (d >= 1 && d <= 31 && m >= 1 && m <= 31) {
        const { startIdx, constraint } = findIntroStart(i);
        const startTok = tokens[startIdx]!;
        if (d <= 12 && m <= 12 && d !== m) {
          hits.push({
            ruleId: 'BR-302',
            slot: 'deadline',
            status: 'warning',
            polarity: 'hedged',
            start: startTok.start,
            end: tok.end,
            canonicalValue: `AMBIGUOUS:${tok.text}`,
            constraint,
            trace: [`BR-302: ambiguous numeric date (${tok.text}; DD/MM vs MM/DD)`, `Source span [${startTok.start}, ${tok.end}) in UTF-16 code units`],
          });
          continue;
        }
        const day = d > 12 ? d : m > 12 ? m : d;
        const month = d > 12 ? m : m > 12 ? d : m;
        if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
          const hedged = hasHedgeNear(tokens, startIdx, i);
          hits.push({
            ruleId: 'BR-302',
            slot: 'deadline',
            status: hedged ? 'warning' : 'ok',
            start: startTok.start,
            end: tok.end,
            canonicalValue: `${y}-${pad2(month)}-${pad2(day)}`,
            constraint,
            ...(hedged ? { polarity: 'hedged' as const } : {}),
            trace: [`BR-302: semantic date (${y}-${pad2(month)}-${pad2(day)}, ${constraint})`, `Source span [${startTok.start}, ${tok.end}) in UTF-16 code units`],
          });
          continue;
        }
      }
    }
    // ISO YYYY-MM-DD
    const iso = tok.text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (iso) {
      const y = Number(iso[1]), m = Number(iso[2]), d = Number(iso[3]);
      if (d >= 1 && d <= 31 && m >= 1 && m <= 12) {
        const { startIdx, constraint } = findIntroStart(i);
        const startTok = tokens[startIdx]!;
        const hedged = hasHedgeNear(tokens, startIdx, i);
        hits.push({
          ruleId: 'BR-302',
          slot: 'deadline',
          status: hedged ? 'warning' : 'ok',
          start: startTok.start,
          end: tok.end,
          canonicalValue: `${y}-${pad2(m)}-${pad2(d)}`,
          constraint,
          ...(hedged ? { polarity: 'hedged' as const } : {}),
          trace: [`BR-302: ISO date (${y}-${pad2(m)}-${pad2(d)}, ${constraint})`, `Source span [${startTok.start}, ${tok.end}) in UTF-16 code units`],
        });
        continue;
      }
    }
    // DD Month (YYYY)
    if (/^\d{1,2}$/.test(tok.lower) && Number(tok.lower) >= 1 && Number(tok.lower) <= 31 && (tokens[i + 1]?.lower ?? '') in MONTHS) {
      const d = Number(tok.lower);
      const m = MONTHS[tokens[i + 1]!.lower]!;
      let endIdx = i + 1;
      let yearStr = '';
      if (/^\d{4}$/.test(tokens[i + 2]?.text ?? '')) {
        endIdx = i + 2;
        yearStr = tokens[i + 2]!.text;
      }
      const { startIdx, constraint } = findIntroStart(i);
      const startTok = tokens[startIdx]!;
      const endTok = tokens[endIdx]!;
      const hedged = hasHedgeNear(tokens, startIdx, endIdx);
      if (!yearStr && tokens[i + 2]?.lower === 'next' && tokens[i + 3]?.lower === 'year') {
        const end = tokens[i + 3]!.end;
        hits.push({
          ruleId:'BR-302', slot:'deadline', status:'warning', polarity:'hedged',
          start:startTok.start, end, constraint,
          trace:['BR-302: relative year needs an explicit year'],
        });
        i += 3;
        continue;
      }
      const canonical = yearStr ? `${yearStr}-${m}-${pad2(d)}` : `${m}-${pad2(d)}`;
      hits.push({
        ruleId: 'BR-302',
        slot: 'deadline',
        status: hedged ? 'warning' : 'ok',
        start: startTok.start,
        end: endTok.end,
        canonicalValue: canonical,
        constraint,
        ...(hedged ? { polarity: 'hedged' as const } : {}),
        trace: [`BR-302: named-month date (${canonical}, ${constraint})`, `Source span [${startTok.start}, ${endTok.end}) in UTF-16 code units`],
      });
      i = endIdx;
      continue;
    }
    // Holiday / relative without explicit date
    if (tok.lower === 'christmas' && !hasReferenceDate) {
      const { startIdx, constraint } = findIntroStart(i);
      const startTok = tokens[startIdx]!;
      hits.push({
        ruleId: 'BR-302',
        slot: 'deadline',
        status: 'warning',
        polarity: 'hedged',
        relative: true,
        start: startTok.start,
        end: tok.end,
        constraint,
        trace: ['BR-302: holiday/relative deadline requires reference date or explicit year', `Source span [${startTok.start}, ${tok.end}) in UTF-16 code units`],
      });
    }
  }
  return hits;
}

function extractBudgets(tokens: Token[], clause: Segment): SemanticHit[] {
  const hits: SemanticHit[] = [];
  const hasBudgetWord = tokens.some(t => t.lower === 'budget');

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]!;
    const prev = tokens[i - 1];
    const next = tokens[i + 1];

    // Match numeric amount with optional suffix: 25k, 25K, 5,000, 25 thousand, 2 lakh, 1.5 million
    const compact = tok.lower.replace(/,/g, '');
    let amount: number | undefined;
    let endIdx = i;
    let inferredCurrency: string | undefined;

    const kMatch = compact.match(/^(\d+(?:\.\d+)?)k$/);
    if (kMatch) {
      amount = Math.round(Number(kMatch[1]) * 1000);
    } else if (/^\d+(?:\.\d+)?$/.test(compact)) {
      const base = Number(compact);
      if (next?.lower === 'thousand') { amount = Math.round(base * 1000); endIdx = i + 1; }
      else if (next?.lower === 'lakh' || next?.lower === 'lakhs') { amount = Math.round(base * 100000); endIdx = i + 1; inferredCurrency = 'INR'; }
      else if (next?.lower === 'million' || next?.lower === 'm') { amount = Math.round(base * 1000000); endIdx = i + 1; }
      else if (hasBudgetWord || ['$', '₹', '€', '£'].includes(prev?.text ?? '') || ['usd', 'inr', 'rupees', 'eur', 'gbp', 'dollars', 'pounds'].includes(next?.lower ?? '')) {
        amount = Math.round(base);
      }
    }

    if (amount === undefined) continue;

    // Detect explicit currency
    let startIdx = i;
    let currency = inferredCurrency ?? 'UNKNOWN';
    if (prev?.text === '₹' || prev?.lower === 'inr' || tokens[endIdx + 1]?.lower === 'rupees' || tokens[endIdx + 1]?.lower === 'inr') {
      currency = 'INR';
      if (prev?.text === '₹' || prev?.lower === 'inr') startIdx = i - 1;
      if (tokens[endIdx + 1]?.lower === 'rupees' || tokens[endIdx + 1]?.lower === 'inr') endIdx++;
    } else if (prev?.text === '$' || prev?.lower === 'usd' || tokens[endIdx + 1]?.lower === 'usd' || tokens[endIdx + 1]?.lower === 'dollars') {
      currency = 'USD';
      if (prev?.text === '$' || prev?.lower === 'usd') startIdx = i - 1;
      if (tokens[endIdx + 1]?.lower === 'usd' || tokens[endIdx + 1]?.lower === 'dollars') endIdx++;
    } else if (prev?.text === '€' || prev?.lower === 'eur' || tokens[endIdx + 1]?.lower === 'eur' || tokens[endIdx + 1]?.lower === 'euros') {
      currency = 'EUR';
      if (prev?.text === '€' || prev?.lower === 'eur') startIdx = i - 1;
      if (tokens[endIdx + 1]?.lower === 'eur' || tokens[endIdx + 1]?.lower === 'euros') endIdx++;
    } else if (prev?.text === '£' || prev?.lower === 'gbp' || tokens[endIdx + 1]?.lower === 'gbp' || tokens[endIdx + 1]?.lower === 'pounds') {
      currency = 'GBP';
      if (prev?.text === '£' || prev?.lower === 'gbp') startIdx = i - 1;
      if (tokens[endIdx + 1]?.lower === 'gbp' || tokens[endIdx + 1]?.lower === 'pounds') endIdx++;
    }

    // Must have either budget keyword in clause or explicit currency marker
    if (!hasBudgetWord && currency === 'UNKNOWN') continue;

    let constraint: string | undefined;
    if (hits.length === 0) {
      const budgetIdx = tokens.findIndex(t => t.lower === 'budget');
      if (budgetIdx >= 0 && budgetIdx < startIdx) {
        startIdx = budgetIdx;
      }
    }
    for (let j = Math.max(0, i - 3); j < i; j++) {
      if (['under', 'max', 'maximum', 'below'].includes(tokens[j]!.lower)) {
        constraint = 'max';
        if (j < startIdx) startIdx = j;
      }
    }

    const hedged = hasHedgeNear(tokens, startIdx, endIdx);
    const startTok = tokens[startIdx]!;
    const endTok = tokens[endIdx]!;
    hits.push({
      ruleId: 'BR-307',
      slot: 'budget',
      status: hedged ? 'warning' : 'ok',
      start: startTok.start,
      end: endTok.end,
      canonicalValue: String(amount),
      currency,
      ...(constraint ? { constraint } : {}),
      ...(hedged ? { polarity: 'hedged' as const } : {}),
      trace: [
        `BR-307: budget amount ${amount} (${currency}${constraint ? `, ${constraint}` : ''})`,
        `Source span [${startTok.start}, ${endTok.end}) in UTF-16 code units`,
      ],
    });
    i = endIdx;
  }
  if (hits.length === 2) {
    const between = clause.text.slice(hits[0]!.end - clause.start, hits[1]!.start - clause.start).trim();
    if (between === '–' || between === '-' || between.toLowerCase() === 'to') {
      const a = hits[0]!;
      const b = hits[1]!;
      return [{
        ruleId: 'BR-307',
        slot: 'budget',
        status: 'warning',
        polarity: 'hedged',
        start: a.start,
        end: b.end,
        canonicalValue: `${a.canonicalValue}-${b.canonicalValue}`,
        currency: a.currency !== 'UNKNOWN' ? a.currency : b.currency,
        constraint: 'range',
        trace: [
          `BR-307: budget range ${a.canonicalValue}-${b.canonicalValue} (${a.currency !== 'UNKNOWN' ? a.currency : b.currency})`,
          `Source span [${a.start}, ${b.end}) in UTF-16 code units`,
        ],
      }];
    }
  }
  return hits;
}

function extractCoordinatedFeatures(tokens: Token[], clause: Segment): SemanticHit[] {
  const hits: SemanticHit[] = [];

  // A. Coordinated list after "to", "including", "supporting", "allowing", or "with" (when not pages)
  const coordIdx = tokens.findIndex((t, idx) => {
    if (idx >= tokens.length - 1) return false;
    const nxt = tokens[idx + 1]!.lower;
    if (t.lower === 'to' && /\b(?:need|needs|want|wants|must|should|allow|allows|enable|enables|features|include|includes|required|website|site|app|application|portal|which is used)\b/i.test(
      clause.text.slice(0, t.start - clause.start),
    ) && !['be', 'launch', 'complete', 'completed', 'confirm', 'need', 'needs', 'needed', 'used', 'able'].includes(nxt)) return true;
    if (['including', 'supporting', 'allowing'].includes(t.lower)) return true;
    if (t.lower === 'with' && !tokens.slice(idx + 1).some(x => ['page', 'pages'].includes(x.lower))) return true;
    return false;
  });
  let listStart = -1;
  let coverageStart: number | undefined;
  if (coordIdx >= 0) {
    const after = tokens.slice(coordIdx + 1);
    const hasSep = after.some(t => t.lower === ',' || t.lower === 'and');
    const firstWord = after[0]?.lower ?? '';
    const isList = hasSep && !['be', 'completed', 'ready', 'launch'].includes(firstWord);
    if (isList) {
      listStart = coordIdx + 1;
      if (tokens[listStart]?.lower === 'users' && tokens[listStart + 1]?.lower === 'to') listStart += 2;
      coverageStart = tokens[0]?.start;
    }
  }

  if (listStart >= 0) {
    // Trim trailing "on the website" etc. if present
    let listEnd = tokens.length - 1;
    const onSiteIdx = tokens.findIndex((t, idx) => idx > listStart && t.lower === 'on' && ['the', 'this'].includes(tokens[idx + 1]?.lower ?? ''));
    if (onSiteIdx > listStart) listEnd = onSiteIdx - 1;

    // Split into coordinated items by ',' and 'and'
    const itemSpans: Token[][] = [];
    let current: Token[] = [];
    for (let i = listStart; i <= listEnd; i++) {
      const tok = tokens[i]!;
      if (tok.lower === ',' || tok.lower === 'and') {
        if (current.length) { itemSpans.push(current); current = []; }
      } else {
        current.push(tok);
      }
    }
    if (current.length) itemSpans.push(current);

    if (itemSpans.length >= 2) {
      const lastItem = itemSpans[itemSpans.length - 1]!;
      const sharedObject = lastItem.length >= 2 ? lastItem.slice(1).map(t => t.lower).join(' ') : '';
      const hedged = hasHedgeNear(tokens, listStart, listEnd);
      for (const item of itemSpans) {
        const firstTok = item[0]!;
        const lastTok = item[item.length - 1]!;
        const rawText = clause.text.slice(firstTok.start - clause.start, lastTok.end - clause.start);
        const normalized = item.length === 1 && sharedObject ? `${firstTok.lower} ${sharedObject}` : rawText.toLowerCase();
        hits.push({
          ruleId: 'BR-304',
          slot: 'features',
          status: hedged ? 'warning' : 'ok',
          start: firstTok.start,
          end: lastTok.end,
          ...(coverageStart !== undefined ? { coverageStart } : {}),
          canonicalValue: normalized,
          ...(hedged ? { polarity: 'hedged' as const } : {}),
          trace: [`BR-304: coordinated feature (${normalized})`, `Source span [${firstTok.start}, ${lastTok.end}) in UTF-16 code units`],
        });
      }
      return hits;
    }
  }

  // B. Explicit negative, hedged, or single-feature clause statements
  const negCue = tokens.findIndex((t, idx) => NEGATION_WORDS.has(t.lower) || (t.lower === 'do' && tokens[idx + 1]?.lower === 'not'));
  if (negCue >= 0) {
    const tail = tokens.slice(negCue + (tokens[negCue]!.lower === 'do' ? 2 : 1)).filter(t => !['add', 'include', 'support', 'have', 'required', 'needed', 'is', 'are', 'be', 'a', 'an', 'the'].includes(t.lower));
    const target = tail.map(t => t.lower).join(' ');
    if (target && !['pages', 'page', 'budget', 'deadline', 'website', 'site', 'web app', 'web application', 'portal', 'landing page'].some(w => target.includes(w))) {
      const firstTok = tokens[negCue]!;
      const lastTok = tokens[tokens.length - 1]!;
      hits.push({
        ruleId: 'BR-304',
        slot: 'features',
        status: 'ok',
        polarity: 'negated',
        start: firstTok.start,
        end: lastTok.end,
        canonicalValue: `negated:${target}`,
        trace: [`BR-304: negated feature (${target})`, `Source span [${firstTok.start}, ${lastTok.end}) in UTF-16 code units`],
      });
    }
    return hits;
  }

  const featureNouns = ['blog', 'login', 'dark mode', 'newsletter', 'contact form', 'downloads', 'user profiles', 'audio streaming', 'cms', 'booking calendar'];
  const clauseLower = clause.text.toLowerCase();
  const matchedNoun = featureNouns.find(fn => {
    const idx = clauseLower.indexOf(fn);
    if (idx < 0) return false;
    const after = clauseLower.slice(idx + fn.length).trimStart();
    return !after.startsWith('website') && !after.startsWith('site');
  });
  if (matchedNoun) {
    const hedged = hasHedgeNear(tokens, 0, tokens.length - 1);
    const idx = clauseLower.indexOf(matchedNoun);
    const start = clause.start + idx;
    const end = start + matchedNoun.length;
    hits.push({
      ruleId: 'BR-304',
      slot: 'features',
      status: hedged ? 'warning' : 'ok',
      ...(hedged ? { polarity: 'hedged' as const } : {}),
      start,
      end,
      canonicalValue: matchedNoun,
      trace: [`BR-304: semantic feature (${matchedNoun})`, `Source span [${start}, ${end}) in UTF-16 code units`],
    });
  }

  return hits;
}

function extractContentOwner(clause: Segment): SemanticHit[] {
  const clientMatch = /\b(?:we|client)\s+(?:will\s+)?(?:supply|provide|send|write|handle)\s+(?:all\s+)?(?:the\s+)?content\b/i.exec(clause.text);
  if (clientMatch && clientMatch.index !== undefined) {
    return [{
      ruleId: 'semantic:contentOwner',
      slot: 'contentOwner',
      status: 'ok',
      start: clause.start + clientMatch.index,
      end: clause.start + clientMatch.index + clientMatch[0].length,
      canonicalValue: 'client',
      trace: ['semantic:contentOwner:client'],
    }];
  }
  const providerMatch = /\b(?:you|agency|freelancer|developer|team)\s+(?:will\s+)?(?:supply|provide|write|create|handle)\s+(?:all\s+)?(?:the\s+)?content\b/i.exec(clause.text);
  if (providerMatch && providerMatch.index !== undefined) {
    return [{
      ruleId: 'semantic:contentOwner',
      slot: 'contentOwner',
      status: 'ok',
      start: clause.start + providerMatch.index,
      end: clause.start + providerMatch.index + providerMatch[0].length,
      canonicalValue: 'provider',
      trace: ['semantic:contentOwner:provider'],
    }];
  }
  return [];
}

export function extractSemanticHits(pack: Pack, clause: Segment, options: { referenceDate?: string }): SemanticHit[] {
  const tokens = tokenize(clause.text, clause.start);
  if (!tokens.length) return [];
  const hasPagesSlot = pack.slots.some(s => s.id === 'pages');
  return [
    ...extractDeliverables(tokens, pack),
    ...(hasPagesSlot ? extractPages(tokens, clause) : []),
    ...extractDeadlines(tokens, Boolean(options.referenceDate)),
    ...extractBudgets(tokens, clause),
    ...extractCoordinatedFeatures(tokens, clause),
    ...extractContentOwner(clause),
  ];
}

export function isMeaningfulResidue(tokens: Token[]): boolean {
  const meaningful = tokens.filter(t => !STOP_WORDS.has(t.lower) && !/^[+,:$£€₹]$/.test(t.lower));
  return meaningful.length >= 1;
}
