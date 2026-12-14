import { describe, expect, it } from 'vitest';
import { analyze } from '../../src/engine/analyze';
import { reviewDecision } from '../../src/decisions/review';
import { applyPatch } from '../../src/patch/apply';
import { appendDecision, appendReply, startHistory } from '../../src/history/session-history';
import {
  formatReviewedMarkdown,
  formatReviewedText,
  type ReviewedDraftSnapshot,
} from '../../src/ui/exports';

describe('reviewed Markdown and plain-text exports', () => {
  it('includes brief, checklist, questions, blockers, verified/manual labels, conflict decisions, and revision summary with settled percentage', () => {
    const base = analyze('website. 5 pages. 8 pages.');
    const v1 = startHistory(base);
    const conflict = base.conflicts[0]!;
    const fivePages = conflict.evidence.find(e => e.quote.text === '5 pages')!;
    const decided = reviewDecision(base, [], {
      conflictId: conflict.id,
      selectedDiagnosticId: fivePages.diagnosticId,
    });
    const v2 = appendDecision(v1, decided.analysis, decided.history[0]!.id);
    const patch = applyPatch({
      source: decided.analysis.source,
      reply: 'Need by 20 Dec.',
      replyAuthor: 'client',
    });
    const v3 = appendReply(v2, patch);

    const draft: ReviewedDraftSnapshot = {
      fields: decided.analysis.brief.fields.map(f =>
        f.slot === 'budget'
          ? { slot: f.slot, value: 'Manual budget note', edited: true }
          : { slot: f.slot, value: f.status === 'settled' ? f.value : '', edited: false },
      ),
      items: [
        { value: 'website', edited: false, checked: true },
        { value: 'Custom checklist item', edited: true, checked: false },
      ],
    };

    const md = formatReviewedMarkdown(patch.analysis, draft, decided.history, v3);
    const txt = formatReviewedText(patch.analysis, draft, decided.history, v3);

    for (const output of [md, txt]) {
      expect(output).toContain('BLOCKED');
      expect(output).toContain('Deliverable: website');
      expect(output).toContain('[Verified');
      expect(output).toContain('Manual budget note');
      expect(output).toContain('Filled by you');
      expect(output).toContain('To be confirmed');
      expect(output).toContain('[x] website');
      expect(output).toContain('[ ] Custom checklist item');
      expect(output).toContain('Selected “5 pages”');
      expect(output).toContain('v1');
      expect(output).toContain('v2');
      expect(output).toContain('v3');
      expect(output).toContain('src:active');
      expect(output).toContain('accepted');
      expect(output).toContain('completenessScore:');
      expect(output).toMatch(/required decisions settled \| \d+%/);
    }
    expect(md).toContain('# BriefReady Reviewed Brief');
    expect(txt).toContain('BRIEFREADY REVIEWED BRIEF');
  });
});
