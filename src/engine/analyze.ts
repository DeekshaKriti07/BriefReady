import website from '../../packs/website.json';
import general from '../../packs/general.json';
import { PackSchema } from '../contract/schemas';
import type { Analysis, AnalyzeOptions, Diagnostic, Pack, SourceRecord } from '../contract/schemas';
import { compile } from '../compiler/compile';
import { verifiedDiagnostics } from './verify';
import { detectConflicts } from './conflicts';
import { rank } from '../questions/rank';
import { validateInput } from '../worker-bridge/input';
import { guard, matchRules, resolveConflicts } from './match';
import type { Candidate } from './match';
import { extractSemanticHits, isMeaningfulResidue } from './semantic';
import { segment, sequenceAt, tokenize, words } from './text';
import type { Span, Token } from './text';
import { selectPackId } from './select-pack';
import { checkClauseAssertion } from './assertion-polarity';

export type { Analysis, AnalyzeOptions } from '../contract/schemas';
const packs = { website: PackSchema.parse(website), general: PackSchema.parse(general) };
export function loadPack(id: Pack['id']): Pack { return packs[id]; }

export function computeCompletenessScore(pack: Pack, brief: Analysis['brief']): number {
  const required = pack.slots.filter(s => !s.advisory);
  const totalWeight = required.reduce((sum, s) => sum + s.weight, 0);
  if (totalWeight <= 0) return 0;
  const verifiedWeight = required
    .filter(s => brief.fields.some(f => f.slot === s.id && f.status === 'settled'))
    .reduce((sum, s) => sum + s.weight, 0);
  return Math.round((verifiedWeight / totalWeight) * 100);
}

function quote(source: string, start: number, end: number): Span {
  return { text: source.slice(start, end), start, end };
}
function id(ruleId: string, start?: number, end?: number): string {
  return `${ruleId}:${start ?? 'missing'}:${end ?? ''}`;
}
function fallbackRule(pack: Pack, slot: string) {
  return pack.rules.find(r => r.slot === slot && r.status === 'ok');
}

export function analyze(source: string, options: AnalyzeOptions = {}): Analysis {
  validateInput(source);
  const pack = loadPack(options.pack ?? selectPackId(source));
  const diagnostics: Diagnostic[] = [];
  const ignored: Span[] = [];

  for (const clause of segment(source)) {
    const tokens = tokenize(clause.text, clause.start);
    const covered = new Set<number>();
    for (let i = 0; i < tokens.length; i++) {
      for (const term of pack.ignored) {
        const seq = words(term);
        if (!sequenceAt(tokens, i, seq)) continue;
        const first = tokens[i], last = tokens[i + seq.length - 1];
        if (!first || !last) continue;
        const end = last.end === clause.end && tokens.length === seq.length ? clause.delimiterEnd : last.end;
        ignored.push(quote(source, first.start, end));
        for (let j = i; j < i + seq.length; j++) covered.add(tokens[j]?.start ?? -1);
      }
    }

    const semanticHits = extractSemanticHits(pack, clause, options);
    const semanticCandidates: Array<Candidate & { semantic?: typeof semanticHits[number] }> = semanticHits.flatMap(hit => {
      const rule = pack.rules.find(r => r.id === hit.ruleId) ?? fallbackRule(pack, hit.slot) ?? pack.rules.find(r => r.slot === hit.slot);
      if (!rule) return [];
      const tokenStart = tokens.findIndex(t => t.start >= hit.start);
      let tokenEnd = tokenStart;
      for (let idx = Math.max(0, tokenStart); idx < tokens.length; idx++) {
        if (tokens[idx]!.end <= hit.end) tokenEnd = idx;
      }
      if (tokenStart < 0) return [];
      return [{
        rule,
        start: hit.start,
        end: hit.end,
        tokenStart,
        tokenEnd,
        segment: clause,
        tokens,
        coverageStart: hit.coverageStart,
        relative: hit.relative,
        trace: [...hit.trace],
        semantic: hit,
      }];
    });

    if (/\b(?:ignore\s+that|scratch\s+that|forget\s+that|disregard\s+that|never\s+mind)\b/i.test(clause.text)) {
      const lowerClause = clause.text.toLowerCase();
      for (const prev of diagnostics) {
        if (prev.status === 'ok' && prev.slot && (lowerClause.includes(prev.slot.toLowerCase()) || (prev.slot === 'contentOwner' && lowerClause.includes('content')))) {
          prev.status = 'warning';
          prev.trace.push('Demoted by subsequent retraction / correction');
        }
      }
    }
    const ruleCandidates = matchRules(pack, clause).filter(c => !covered.has(c.start));
    const matches = resolveConflicts([...semanticCandidates, ...ruleCandidates]) as Array<Candidate & { semantic?: typeof semanticHits[number] }>;
    const cover = (a: number, b: number) => tokens.filter(t => t.start >= a && t.end <= b).forEach(t => covered.add(t.start));

    for (const match of matches) {
      const sem = match.semantic;
      const guarded = guard(pack, match);
      let status: Diagnostic['status'] = (sem?.polarity === 'negated' && sem.slot === 'features')
        ? 'warning'
        : (sem?.status === 'warning' || guarded.unclear)
          ? 'warning'
          : (sem?.status ?? match.rule.status);
      const trace = [...match.trace, ...guarded.trace];
      if (match.rule.slot === 'contentOwner' && !options.declaredContentOwner) {
        status = 'warning';
        trace.push('Content owner needs the user toggle: Declared by you');
      }
      if ((match.relative || sem?.relative) && !options.referenceDate) {
        status = 'warning';
        trace.push('Relative deadline requires a user-entered reference date');
      }
      const assertion = checkClauseAssertion(
        clause.text,
        source.slice(clause.start, clause.delimiterEnd),
        match.rule.slot ?? '',
        sem?.polarity,
        match.start - clause.start,
      );
      if (assertion.nonAssertive) {
        status = 'warning';
        trace.push(`Non-assertive clause (${assertion.reasons.join(', ')})`);
        if (assertion.reasons.includes('retraction / correction')) {
          for (const prev of diagnostics) {
            if (prev.slot === match.rule.slot && prev.status === 'ok') {
              prev.status = 'warning';
              prev.trace.push('Demoted by subsequent retraction / correction');
            }
          }
        }
      }
      cover(match.coverageStart ?? match.start, match.end);
      guarded.covered.forEach(t => covered.add(t.start));
      const q = quote(source, match.start, match.end);
      const polarity = sem?.polarity ?? (guarded.negated ? 'negated' as const : guarded.hedged ? 'hedged' as const : undefined);
      diagnostics.push({
        id: id(match.rule.id, q.start, q.end),
        ruleId: match.rule.id,
        slot: match.rule.slot,
        status,
        quote: q,
        trace,
        dependencies: match.rule.dependsOn ?? [],
        line: clause.line,
        ...(polarity ? { polarity } : {}),
        ...(sem?.canonicalValue ? { canonicalValue: sem.canonicalValue } : {}),
        ...(sem?.currency ? { currency: sem.currency } : {}),
        ...(sem?.constraint ? { constraint: sem.constraint } : {}),
      });
      if ((match.relative || sem?.relative) && !options.referenceDate) {
        diagnostics.push({
          id: id('BR-401', q.start, q.end),
          ruleId: 'BR-401',
          slot: 'deadline',
          status: 'warning',
          quote: q,
          trace: ['BR-401: no user-entered reference date; deadline remains unsettled'],
          dependencies: [],
          line: clause.line,
        });
      }
      if ((match.featureCount ?? 0) > pack.settings.simpleFeatureThreshold) {
        const simple = matches.find(m => m.rule.id === 'BR-201' && source.slice(m.start, m.end).toLowerCase() === 'simple');
        if (simple) {
          diagnostics.push({
            id: id('BR-402', q.start, q.end),
            ruleId: 'BR-402',
            slot: 'features',
            status: 'warning',
            quote: q,
            trace: [`BR-402: ${match.featureCount} explicit features exceeds initial threshold ${pack.settings.simpleFeatureThreshold}`, `"simple" at [${simple.start}, ${simple.end})`],
            dependencies: [],
            line: clause.line,
          });
        }
      }
    }

    let residue: Token[] = [];
    const flush = () => {
      if (residue.length && isMeaningfulResidue(residue)) {
        const first = residue[0]!, last = residue[residue.length - 1]!;
        const q = quote(source, first.start, last.end);
        diagnostics.push({
          id: id('BR-000', q.start, q.end),
          ruleId: 'BR-000',
          status: 'warning',
          quote: q,
          trace: ['Unmatched non-filler wording: requires a human read; no field inferred'],
          dependencies: [],
          readByYou: false,
          line: clause.line,
        });
      }
      residue = [];
    };
    for (const token of tokens) {
      if (covered.has(token.start) || (pack.filler ?? []).includes(token.lower) || ['+', ',', ':', '$', '£', '€', '₹'].includes(token.lower)) {
        flush();
        continue;
      }
      residue.push(token);
    }
    flush();
  }

  for (const slot of pack.slots.filter(s => !s.advisory)) {
    if (diagnostics.some(d => d.slot === slot.id && d.ruleId !== 'BR-203' && d.ruleId !== 'BR-401' && d.ruleId !== 'BR-402')) continue;
    const rule = fallbackRule(pack, slot.id);
    if (!rule) continue;
    diagnostics.push({
      id: id(rule.id),
      ruleId: rule.id,
      slot: slot.id,
      status: 'error',
      trace: [`No explicit source match settles ${slot.label}`, `Pack decision ${slot.id}; unresolved field is "To be confirmed"`],
      dependencies: rule.dependsOn ?? [],
    });
  }

  diagnostics.sort((a, b) => a.ruleId.localeCompare(b.ruleId) || (a.quote?.start ?? Infinity) - (b.quote?.start ?? Infinity));
  ignored.sort((a, b) => a.start - b.start);
  const distant = diagnostics.find(d => d.ruleId === 'BR-302' && /\bnext year$/i.test(d.quote?.text ?? ''));
  const urgency = diagnostics.find(d => d.ruleId === 'BR-203' &&
    (distant ? /^(?:asap|urgent|quickly)$/i.test(d.quote?.text ?? '') : d.quote?.text.toLowerCase() === 'asap'));
  const dated = distant ?? diagnostics.find(d => d.ruleId === 'BR-302' && d.status === 'ok' && d.quote);
  if (urgency?.quote && dated?.quote) {
    diagnostics.push({
      id: id('BR-403', dated.quote.start, dated.quote.end),
      ruleId: 'BR-403',
      slot: 'deadline',
      status: 'warning',
      quote: dated.quote,
      trace: ['Urgency and a date both appear; ask whether these expectations agree.', `Related urgency at [${urgency.quote.start}, ${urgency.quote.end})`],
      dependencies: [],
    });
  }

  const verified = verifiedDiagnostics(source, diagnostics);
  const conflicts = detectConflicts(pack, verified);
  const brief = compile(pack, verified, conflicts, { id: 'src:request:1', text: source, eligibility: 'accepted' });
  const settled = brief.fields.filter(f => f.status === 'settled').length;
  const total = brief.fields.length;
  const conflictedSlots = new Set(conflicts.map(conflict => conflict.slot));
  const blockers = [
    ...brief.fields.filter(f => f.status === 'unresolved' && !conflictedSlots.has(f.slot)).map(f => f.slot),
    ...conflicts.map(conflict => conflict.id),
    ...diagnostics.filter(d => d.ruleId === 'BR-000' && !d.readByYou).map(d => d.id),
  ];

  return {
    source,
    packId: pack.id,
    packVersion: pack.version,
    ...(options.declaredProjectType ? { declaredProjectType: options.declaredProjectType } : {}),
    diagnostics: verified,
    ignored,
    conflicts,
    brief,
    questions: rank(pack, verified, brief, conflicts),
    settled,
    total,
    completenessScore: computeCompletenessScore(pack, brief),
    blockers,
    gate: blockers.length ? 'BLOCKED' : 'READY',
  };
}

export function analyzeSources(sources: readonly SourceRecord[], options: AnalyzeOptions = {}): Analysis {
  const accepted = [...sources]
    .filter(s => s.eligibility === 'accepted')
    .sort((a, b) => a.id.localeCompare(b.id));
  const primaryRequest = sources.find(s => s.role === 'request' && s.eligibility === 'accepted') ?? accepted[0];
  const combinedForPack = accepted.map(s => s.text).join('\n');
  const pack = loadPack(options.pack ?? selectPackId(combinedForPack));

  const perSourceDiagnostics: Diagnostic[] = [];
  const ignored: Span[] = [];
  for (const src of accepted) {
    const single = analyze(src.text, { ...options, pack: pack.id });
    for (const d of single.diagnostics) {
      if (!d.quote) continue;
      perSourceDiagnostics.push({
        ...d,
        id: `${src.id}:${d.id}`,
        sourceId: src.id,
      });
    }
    if (src.id === primaryRequest?.id) ignored.push(...single.ignored);
  }

  for (const slot of pack.slots.filter(s => !s.advisory)) {
    if (perSourceDiagnostics.some(d => d.slot === slot.id && d.ruleId !== 'BR-203' && d.ruleId !== 'BR-401' && d.ruleId !== 'BR-402')) continue;
    const rule = fallbackRule(pack, slot.id);
    if (!rule) continue;
    perSourceDiagnostics.push({
      id: id(rule.id),
      ruleId: rule.id,
      slot: slot.id,
      status: 'error',
      trace: [`No explicit source match settles ${slot.label}`, `Pack decision ${slot.id}; unresolved field is "To be confirmed"`],
      dependencies: rule.dependsOn ?? [],
    });
  }

  perSourceDiagnostics.sort((a, b) => a.ruleId.localeCompare(b.ruleId) || (a.sourceId ?? '').localeCompare(b.sourceId ?? '') || (a.quote?.start ?? Infinity) - (b.quote?.start ?? Infinity));
  const conflicts = detectConflicts(pack, perSourceDiagnostics, accepted);
  const brief = compile(pack, perSourceDiagnostics, conflicts, accepted);
  const settled = brief.fields.filter(f => f.status === 'settled').length;
  const total = brief.fields.length;
  const conflictedSlots = new Set(conflicts.map(conflict => conflict.slot));
  const blockers = [
    ...brief.fields.filter(f => f.status === 'unresolved' && !conflictedSlots.has(f.slot)).map(f => f.slot),
    ...conflicts.map(conflict => conflict.id),
    ...perSourceDiagnostics.filter(d => d.ruleId === 'BR-000' && !d.readByYou).map(d => d.id),
  ];

  return {
    source: primaryRequest?.text ?? '',
    packId: pack.id,
    packVersion: pack.version,
    ...(options.declaredProjectType ? { declaredProjectType: options.declaredProjectType } : {}),
    diagnostics: perSourceDiagnostics,
    ignored,
    conflicts,
    brief,
    questions: rank(pack, perSourceDiagnostics, brief, conflicts),
    settled,
    total,
    completenessScore: computeCompletenessScore(pack, brief),
    blockers,
    gate: blockers.length ? 'BLOCKED' : 'READY',
    sources: [...sources],
  };
}
