import { describe, expect, it } from 'vitest';
import { analyze } from '../../src/engine/analyze';
import { reviewDecision } from '../../src/decisions/review';
import { applyPatch } from '../../src/patch/apply';
import {
  appendDecision,
  appendReply,
  getAdjacentTransition,
  startHistory,
} from '../../src/history/session-history';

describe('multi-revision reply and decision session history', () => {
  it('starts at v1, appends successive immutable reply and decision revisions, and supports adjacent navigation', () => {
    const base = analyze('Build a modern website quickly');
    const v1 = startHistory(base);
    expect(v1).toHaveLength(1);
    expect(v1[0]).toMatchObject({ version: 1, kind: 'analysis', analysis: base });

    const v1Snapshot = structuredClone(v1);

    const patch1 = applyPatch({
      source: base.source,
      reply: '5 pages. 8 pages.',
      replyAuthor: 'client',
    });
    const v2 = appendReply(v1, patch1);
    expect(v1).toEqual(v1Snapshot);
    expect(v2).toHaveLength(2);
    expect(v2[1]).toMatchObject({ version: 2, kind: 'reply', analysis: patch1.analysis, patch: patch1 });

    const conflict = patch1.analysis.conflicts.find(c => c.slot === 'pages')!;
    const choice = conflict.evidence.find(e => e.quote.text === '5 pages')!;
    const decided = reviewDecision(patch1.analysis, [], {
      conflictId: conflict.id,
      selectedDiagnosticId: choice.diagnosticId,
    });
    const v3 = appendDecision(v2, decided.analysis, decided.history[0]!.id);
    expect(v3).toHaveLength(3);
    expect(v3[2]).toMatchObject({
      version: 3,
      kind: 'decision',
      analysis: decided.analysis,
      decisionRecordId: decided.history[0]!.id,
    });

    const patch2 = applyPatch({
      source: decided.analysis.source,
      reply: 'Need by 20 Dec.',
      replyAuthor: 'client',
    });
    const v4 = appendReply(v3, patch2);
    expect(v4).toHaveLength(4);
    expect(v4.map(r => r.version)).toEqual([1, 2, 3, 4]);
    expect(v4[0]!.analysis.source).toBe('Build a modern website quickly');
    expect(v4[3]!.analysis.source).toBe('Build a modern website quickly\n5 pages. 8 pages.\nNeed by 20 Dec.');

    const t0 = getAdjacentTransition(v4, 0)!;
    expect(t0.before.version).toBe(1);
    expect(t0.after.version).toBe(2);
    expect(t0.totalTransitions).toBe(3);

    const t2 = getAdjacentTransition(v4, 2)!;
    expect(t2.before.version).toBe(3);
    expect(t2.after.version).toBe(4);
  });

  it('rejects a stale or non-extending patch and duplicate revisions', () => {
    const base = analyze('Build a modern website quickly');
    const v1 = startHistory(base);
    const stalePatch = applyPatch({
      source: 'Different source text',
      reply: '5 pages.',
      replyAuthor: 'client',
    });
    expect(() => appendReply(v1, stalePatch)).toThrow();

    const validPatch = applyPatch({
      source: base.source,
      reply: '5 pages.',
      replyAuthor: 'client',
    });
    const v2 = appendReply(v1, validPatch);
    expect(() => appendReply(v2, validPatch)).toThrow();
  });
});
