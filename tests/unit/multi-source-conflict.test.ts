import { applyPatch } from '../../src/patch/apply';
import { describe, expect, it } from 'vitest';
import type { SourceRecord } from '../../src/contract/schemas';
import { analyzeSources } from '../../src/engine/analyze';
import { reviewDecision } from '../../src/decisions/review';
import { buildJsonExport } from '../../src/ui/exports';

const SOURCES: SourceRecord[] = [
  { id: 'src:request', role: 'request', format: 'typed', eligibility: 'accepted', text: 'Build a website. 5 pages.', revisionIntroduced: 1 },
  { id: 'src:att-accepted', role: 'attachment', filename: 'spec.txt', format: 'txt', eligibility: 'accepted', text: '8 pages.', revisionIntroduced: 1 },
  { id: 'src:att-pending', role: 'attachment', filename: 'pending.txt', format: 'txt', eligibility: 'pending_review', text: '12 pages.', revisionIntroduced: 1 },
  { id: 'src:att-rejected', role: 'attachment', filename: 'rejected.txt', format: 'txt', eligibility: 'rejected', text: '15 pages.', revisionIntroduced: 1 },
];

describe('true multi-source conflict handling (Task 2)', () => {
  it('creates an unresolved pages conflict from separate accepted sources while excluding pending and rejected sources', () => {
    const analysis = analyzeSources(SOURCES);
    expect(analysis.conflicts).toHaveLength(1);
    const conflict = analysis.conflicts[0]!;
    expect(conflict.slot).toBe('pages');
    expect(new Set(conflict.evidence.map(e => e.sourceId))).toEqual(new Set(['src:request', 'src:att-accepted']));
    expect(new Set(conflict.evidence.map(e => e.quote.text))).toEqual(new Set(['5 pages', '8 pages']));

    // Every conflict quote verifies against its OWN SourceRecord, not concatenated text
    for (const ev of conflict.evidence) {
      const ownSource = SOURCES.find(s => s.id === ev.sourceId)!;
      expect(ownSource.text.slice(ev.quote.start, ev.quote.end)).toBe(ev.quote.text);
    }

    // Pending and rejected sources contribute zero diagnostics or conflict evidence
    const quotes = analysis.diagnostics.map(d => d.quote?.text).filter(Boolean);
    expect(quotes).not.toContain('12 pages');
    expect(quotes).not.toContain('15 pages');

    // Reversing source array produces the exact same unresolved conflict
    const reversed = analyzeSources([...SOURCES].reverse());
    expect(reversed.conflicts[0]!.evidence.map(e => e.quote.text).sort()).toEqual(['5 pages', '8 pages']);
    expect(reversed.gate).toBe('BLOCKED');

    // Decision ledger records explicit selection and preserves append-only clear/reselect history
    const fivePages = conflict.evidence.find(e => e.sourceId === 'src:request')!;
    const step1 = reviewDecision(analysis, [], {
      conflictId: conflict.id,
      selectedDiagnosticId: fivePages.diagnosticId,
      sourceId: fivePages.sourceId,
      rationale: 'Client confirmed request page count.',
      decidedBy: 'user',
      now: () => '2026-12-08T10:00:00Z',
    });
    expect(step1.analysis.brief.fields.find(f => f.slot === 'pages')?.value).toBe('5 pages');
    const step2 = reviewDecision(step1.analysis, step1.history, {
      conflictId: conflict.id,
      selectedDiagnosticId: undefined,
      decidedBy: 'user',
      now: () => '2026-12-08T10:01:00Z',
    });
    expect(step2.history).toHaveLength(2);
    expect(step2.analysis.brief.fields.find(f => f.slot === 'pages')?.status).toBe('unresolved');

    // JSON export preserves sources, eligibility, conflict evidence, and decisionHistory
    const exported = buildJsonExport(step2.analysis, undefined, step2.history);
    expect(exported.sources?.map(s => [s.id, s.eligibility])).toEqual([
      ['src:request', 'accepted'],
      ['src:att-accepted', 'accepted'],
      ['src:att-pending', 'pending_review'],
      ['src:att-rejected', 'rejected'],
    ]);
    expect(new Set(exported.conflicts[0]!.evidence.map(e => e.sourceId))).toEqual(new Set(['src:request', 'src:att-accepted']));
    expect(exported.decisionHistory).toHaveLength(2);
  });

  it('property: conflict detection and unresolved gate are invariant to source array ordering', () => {
    const permutations = [
      SOURCES,
      [...SOURCES].reverse(),
      [SOURCES[1]!, SOURCES[3]!, SOURCES[0]!, SOURCES[2]!],
      [SOURCES[2]!, SOURCES[1]!, SOURCES[3]!, SOURCES[0]!],
    ];
    const baseline = analyzeSources(permutations[0]!);
    for (const perm of permutations.slice(1)) {
      const res = analyzeSources(perm);
      expect(res.gate).toBe(baseline.gate);
      expect(res.conflicts.map(c => c.id)).toEqual(baseline.conflicts.map(c => c.id));
      expect(res.conflicts[0]!.evidence).toEqual(baseline.conflicts[0]!.evidence);
    }
  });
});

it('retains attachment provenance after applying a client reply through the analysis pipeline', () => {
  const sources = SOURCES.map(source => source.role === 'request' ? { ...source, id: 'src:request:1' } : source);
  const source = sources[0]!.text;
  const patch = applyPatch({ source, reply: 'Need by 20 Dec.', replyAuthor: 'client' }, sources);
  expect(patch.replyMapping.status).toBe('mapped');
  const conflict = patch.analysis.conflicts.find(item => item.slot === 'pages')!;
  const attachmentClaim = conflict.evidence.find(item => item.sourceId === 'src:att-accepted')!;
  const resolved = reviewDecision(patch.analysis, [], {
    conflictId: conflict.id, selectedDiagnosticId: attachmentClaim.diagnosticId,
  });
  const exported = buildJsonExport(resolved.analysis);
  expect(exported.decisionHistory[0]?.sourceId).toBe('src:att-accepted');
  expect(exported.brief.fields.find(item => item.slot === 'pages')?.value).toBe('8 pages');
  expect(exported.brief.fields.find(item => item.slot === 'deadline')?.value).toBe('Need by 20 Dec');
});
