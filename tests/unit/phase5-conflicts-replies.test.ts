import { describe, expect, it } from 'vitest';
import { analyze } from '../../src/engine/analyze';
import { tryAssertEvidence } from '../../src/engine/evidence-guard';
import { applyPatch } from '../../src/patch/apply';

describe('Phase 5 conflict & reply fixtures', () => {
  it('handles required conflict and equivalence cases', () => {
    expect(analyze('website. 5 pages. 8 pages.').conflicts.some(c => c.slot === 'pages')).toBe(true);
    expect(analyze('website. budget is ₹50k. budget is ₹80k.').conflicts.some(c => c.slot === 'budget')).toBe(true);
    expect(analyze('website. budget is $500. budget is ₹50,000.').conflicts.some(c => c.slot === 'budget')).toBe(true);
    expect(analyze('website. include blog. do not include blog.').conflicts.some(c => c.slot === 'features')).toBe(true);
    expect(analyze('website. Need by 20 Dec. Need by 25 Dec.').conflicts.some(c => c.slot === 'deadline')).toBe(true);
    expect(analyze('website. 5 pages. five pages.').conflicts).toHaveLength(0);
    expect(analyze('website. budget is ₹25k. budget is 25000 rupees.').conflicts).toHaveLength(0);
    expect(analyze('website with search, filtering and dark mode.').conflicts).toHaveLength(0);
  });

  it('activates conflicts across accepted attachment but never from pending_review attachment', () => {
    const req = { id: 'src:req', role: 'request' as const, format: 'typed' as const, eligibility: 'accepted' as const, text: 'website. 5 pages.', revisionIntroduced: 1 };
    const attAccepted = { id: 'src:att', role: 'attachment' as const, format: 'txt' as const, eligibility: 'accepted' as const, text: '8 pages.', revisionIntroduced: 1 };
    const attPending = { ...attAccepted, eligibility: 'pending_review' as const };

    expect(Boolean(tryAssertEvidence(attAccepted, { sourceId: attAccepted.id, quote: { text: '8 pages', start: 0, end: 7 } }))).toBe(true);
    expect(tryAssertEvidence(attPending, { sourceId: attPending.id, quote: { text: '8 pages', start: 0, end: 7 } })).toBeUndefined();

    const combinedAccepted = [req, attAccepted].filter(s => s.eligibility === 'accepted').map(s => s.text).join('\n');
    expect(analyze(combinedAccepted).conflicts.some(c => c.slot === 'pages')).toBe(true);

    const combinedPending = [req, attPending].filter(s => s.eligibility === 'accepted').map(s => s.text).join('\n');
    const pendingRes = analyze(combinedPending);
    expect(pendingRes.conflicts).toHaveLength(0);
    expect(pendingRes.brief.fields.find(f => f.slot === 'pages')?.value).toBe('5 pages');
  });

  it('handles required reply fixtures cleanly', () => {
    const base = analyze('Build a website');
    // 1. Direct answer
    const direct = applyPatch({ source: base.source, reply: '5 pages.', replyAuthor: 'client' });
    expect(direct.replyMapping.status).toBe('mapped');
    // 2. Ambiguous short yes / As discussed remain unmapped
    const yes = applyPatch({ source: base.source, reply: 'yes', replyAuthor: 'client' });
    expect(yes.replyMapping.status).toBe('unmapped');
    const discussed = applyPatch({ source: base.source, reply: 'As discussed.', replyAuthor: 'client' });
    expect(discussed.replyMapping.status).toBe('unmapped');
    // 3. Reply introducing a new conflict keeps slot unresolved
    const p1 = applyPatch({ source: base.source, reply: '5 pages.', replyAuthor: 'client' });
    const p2 = applyPatch({ source: p1.analysis.source, reply: 'Actually 8 pages.', replyAuthor: 'client' });
    expect(p2.analysis.conflicts.some(c => c.slot === 'pages')).toBe(true);
    expect(p2.analysis.gate).toBe('BLOCKED');
  });
});
