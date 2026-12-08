import { describe, expect, it } from 'vitest';
import { DecisionRecordSchema } from '../../src/contract/schemas';
import { analyze } from '../../src/engine/analyze';
import { reviewDecision } from '../../src/decisions/review';

describe('reviewed conflict decisions and decision history', () => {
  it('starts with nothing selected, keeps conflicted slot unresolved, and settles only after an explicit reviewed choice', () => {
    const base = analyze('website. 5 pages. 8 pages.');
    expect(base.conflicts).toHaveLength(1);
    const conflict = base.conflicts[0]!;
    expect(base.brief.fields.find(f => f.slot === 'pages')?.status).toBe('unresolved');
    expect(base.blockers).toContain(conflict.id);
    expect(base.gate).toBe('BLOCKED');

    const fivePages = conflict.evidence.find(item => item.quote.text === '5 pages')!;
    const result = reviewDecision(base, [], {
      conflictId: conflict.id,
      selectedDiagnosticId: fivePages.diagnosticId,
    });

    expect(result.history).toHaveLength(1);
    expect(DecisionRecordSchema.safeParse(result.history[0]).success).toBe(true);
    expect(result.history[0]).toMatchObject({
      conflictId: conflict.id,
      slot: 'pages',
      selectedDiagnosticId: fivePages.diagnosticId,
      quote: fivePages.quote,
      revision: 1,
      status: 'selected',
      reviewedByUser: true,
    });
    expect(result.history[0]!.previousId).toBeUndefined();

    const pagesField = result.analysis.brief.fields.find(f => f.slot === 'pages');
    expect(pagesField).toEqual({
      slot: 'pages',
      status: 'settled',
      value: '5 pages',
      evidenceIds: [fivePages.diagnosticId],
    });
    expect(result.analysis.blockers).not.toContain(conflict.id);
    expect(result.analysis.conflicts).toEqual(base.conflicts);
    expect(result.analysis.questions.some(q => q.slot === 'pages')).toBe(false);
    expect(result.analysis.settled).toBe(base.settled + 1);
  });

  it('appends immutable history with previousId when changing a choice and restores the blocker when cleared', () => {
    const base = analyze('website. 5 pages. 8 pages.');
    const conflict = base.conflicts[0]!;
    const fivePages = conflict.evidence.find(item => item.quote.text === '5 pages')!;
    const eightPages = conflict.evidence.find(item => item.quote.text === '8 pages')!;

    const first = reviewDecision(base, [], {
      conflictId: conflict.id,
      selectedDiagnosticId: fivePages.diagnosticId,
    });
    const firstSnapshot = structuredClone(first.history);

    const second = reviewDecision(base, first.history, {
      conflictId: conflict.id,
      selectedDiagnosticId: eightPages.diagnosticId,
    });

    expect(first.history).toEqual(firstSnapshot);
    expect(second.history).toHaveLength(2);
    expect(second.history[1]).toMatchObject({
      conflictId: conflict.id,
      slot: 'pages',
      selectedDiagnosticId: eightPages.diagnosticId,
      quote: eightPages.quote,
      revision: 2,
      previousId: first.history[0]!.id,
      status: 'selected',
      reviewedByUser: true,
    });
    expect(second.analysis.brief.fields.find(f => f.slot === 'pages')).toEqual({
      slot: 'pages',
      status: 'settled',
      value: '8 pages',
      evidenceIds: [eightPages.diagnosticId],
    });

    const cleared = reviewDecision(base, second.history, {
      conflictId: conflict.id,
    });
    expect(cleared.history).toHaveLength(3);
    expect(cleared.history[2]).toMatchObject({
      conflictId: conflict.id,
      slot: 'pages',
      revision: 3,
      previousId: second.history[1]!.id,
      status: 'cleared',
      reviewedByUser: true,
    });
    expect(cleared.history[2]!.selectedDiagnosticId).toBeUndefined();
    expect(cleared.history[2]!.quote).toBeUndefined();
    expect(cleared.analysis.brief.fields.find(f => f.slot === 'pages')?.status).toBe('unresolved');
    expect(cleared.analysis.blockers).toContain(conflict.id);
    expect(cleared.analysis.questions.some(q => q.slot === 'pages')).toBe(true);
    expect(cleared.analysis.settled).toBe(base.settled);
  });

  it('rejects choices that are not part of the conflict', () => {
    const base = analyze('website. 5 pages. 8 pages.');
    const conflict = base.conflicts[0]!;
    const deliverableDiag = base.diagnostics.find(d => d.slot === 'deliverable')!;

    expect(() =>
      reviewDecision(base, [], {
        conflictId: conflict.id,
        selectedDiagnosticId: deliverableDiag.id,
      }),
    ).toThrow();

    expect(() =>
      reviewDecision(base, [], {
        conflictId: 'conflict:missing',
        selectedDiagnosticId: conflict.evidence[0]!.diagnosticId,
      }),
    ).toThrow();
  });

  it('never chooses a winner from reordered evidence or upload/source order', () => {
    const forward = analyze('website. 5 pages. 8 pages.');
    const reversed = analyze('website. 8 pages. 5 pages.');

    expect(forward.brief.fields.find(f => f.slot === 'pages')?.status).toBe('unresolved');
    expect(reversed.brief.fields.find(f => f.slot === 'pages')?.status).toBe('unresolved');
    expect(forward.gate).toBe('BLOCKED');
    expect(reversed.gate).toBe('BLOCKED');
  });

  it('invalidates an active choice when source or diagnostic changes without deleting history', () => {
    const base = analyze('website. 5 pages. 8 pages.');
    const conflict = base.conflicts[0]!;
    const fivePages = conflict.evidence.find(item => item.quote.text === '5 pages')!;
    const decided = reviewDecision(base, [], {
      conflictId: conflict.id,
      selectedDiagnosticId: fivePages.diagnosticId,
    });

    // Source changes: offsets shift and "5 pages" is replaced with "6 pages"
    const updatedBase = analyze('website. 6 pages. 8 pages.');
    const updatedConflict = updatedBase.conflicts[0]!;
    const eightPagesUpdated = updatedConflict.evidence.find(item => item.quote.text === '8 pages')!;

    // When re-evaluating or recording a new decision against updatedBase, stale history does not settle '6 pages'/'8 pages'
    const clearedOrReapplied = reviewDecision(updatedBase, decided.history, {
      conflictId: updatedConflict.id,
      selectedDiagnosticId: eightPagesUpdated.diagnosticId,
    });
    expect(clearedOrReapplied.history).toHaveLength(2);
    expect(clearedOrReapplied.history[0]).toEqual(decided.history[0]);

    // And if we apply stale history directly without a new valid choice, the conflict remains unresolved
    const reEvaluated = reviewDecision(updatedBase, decided.history, {
      conflictId: updatedConflict.id,
    });
    expect(reEvaluated.analysis.brief.fields.find(f => f.slot === 'pages')?.status).toBe('unresolved');
    expect(reEvaluated.analysis.blockers).toContain(updatedConflict.id);
    expect(reEvaluated.history[0]).toEqual(decided.history[0]);
  });

  it('supports multiple independent conflicts and reaches READY when all blockers are resolved', () => {
    const source =
      "website. 5 pages. 8 pages. features: login, blog. Need by 20 Dec. Need by 25 Dec. I'll send text. done when live. budget 5000.";
    const base = analyze(source, { declaredContentOwner: true });
    expect(base.conflicts.length).toBeGreaterThanOrEqual(2);
    const pagesConflict = base.conflicts.find(c => c.slot === 'pages')!;
    const deadlineConflict = base.conflicts.find(c => c.slot === 'deadline')!;

    const step1 = reviewDecision(base, [], {
      conflictId: pagesConflict.id,
      selectedDiagnosticId: pagesConflict.evidence[0]!.diagnosticId,
    });
    expect(step1.analysis.brief.fields.find(f => f.slot === 'pages')?.status).toBe('settled');
    expect(step1.analysis.brief.fields.find(f => f.slot === 'deadline')?.status).toBe('unresolved');
    expect(step1.analysis.gate).toBe('BLOCKED');

    const step2 = reviewDecision(base, step1.history, {
      conflictId: deadlineConflict.id,
      selectedDiagnosticId: deadlineConflict.evidence[1]!.diagnosticId,
    });
    expect(step2.analysis.brief.fields.find(f => f.slot === 'pages')?.status).toBe('settled');
    expect(step2.analysis.brief.fields.find(f => f.slot === 'deadline')?.status).toBe('settled');
    expect(step2.analysis.blockers).toEqual([]);
    expect(step2.analysis.gate).toBe('READY');
  });

  it('records sourceId, chosenQuoteRef, rationale, decidedBy, and deterministic timestamp without using time to pick winners', () => {
    const base = analyze('website. 5 pages. 8 pages.');
    const conflict = base.conflicts[0]!;
    const fivePages = conflict.evidence.find(item => item.quote.text === '5 pages')!;
    const result = reviewDecision(base, [], {
      conflictId: conflict.id,
      selectedDiagnosticId: fivePages.diagnosticId,
      rationale: 'Client confirmed 5 pages in call',
      decidedBy: 'Ashwin',
      sourceId: 'src:request:1',
      now: () => '2026-12-08T10:30:00.000Z',
    });
    expect(result.history[0]).toMatchObject({
      sourceId: 'src:request:1',
      rationale: 'Client confirmed 5 pages in call',
      decidedBy: 'Ashwin',
      timestamp: '2026-12-08T10:30:00.000Z',
      chosenQuoteRef: {
        sourceId: 'src:request:1',
        quote: fivePages.quote,
      },
    });
  });
});
