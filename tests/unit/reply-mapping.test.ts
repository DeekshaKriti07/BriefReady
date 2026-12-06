import { describe, expect, it } from 'vitest';
import { applyPatch } from '../../src/patch/apply';

describe('client reply to question mapping', () => {
  it('maps one confirmed reply answer to its open question', () => {
    const result = applyPatch({ source: 'website', reply: '5 pages', replyAuthor: 'client' });
    expect(result.replyMapping).toEqual({
      status: 'mapped',
      mappings: [{ slot: 'pages', questionRuleId: 'BR-303', diagnosticIds: ['BR-303:8:15'] }],
    });
  });

  it('maps several explicit answers independently instead of guessing one winner', () => {
    const result = applyPatch({
      source: 'website',
      reply: "5 pages. Need by 20 Dec. I'll send text",
      replyAuthor: 'client',
      declareReplyContentOwner: true,
    });
    expect(result.replyMapping.status).toBe('mapped');
    if (result.replyMapping.status !== 'mapped') throw new Error('Expected mapped reply');
    expect(result.replyMapping.mappings.map(mapping => mapping.slot).sort()).toEqual(['contentOwner', 'deadline', 'pages']);
  });

  it('keeps a warning-only reply ambiguous when it points at several open questions', () => {
    const result = applyPatch({ source: 'website', reply: 'modern quickly', replyAuthor: 'client' });
    expect(result.replyMapping).toEqual({
      status: 'ambiguous',
      candidateSlots: ['deadline', 'style'],
      diagnosticIds: ['BR-201:8:14', 'BR-203:15:22'],
    });
    expect(result.afterSettled).toBe(result.beforeSettled);
  });

  it('keeps unrecognized reply wording unmapped', () => {
    const result = applyPatch({ source: 'website', reply: 'quux', replyAuthor: 'client' });
    expect(result.replyMapping).toEqual({ status: 'unmapped', diagnosticIds: ['BR-000:8:12'] });
    expect(result.afterSettled).toBe(result.beforeSettled);
  });

  it('groups repeated evidence for the same question and keeps UTF-16 offsets', () => {
    const result = applyPatch({ source: '😀 website', reply: '5 pages. 5 pages', replyAuthor: 'client' });
    expect(result.replyMapping.status).toBe('mapped');
    if (result.replyMapping.status !== 'mapped') throw new Error('Expected mapped reply');
    expect(result.replyMapping.mappings).toHaveLength(1);
    expect(result.replyMapping.mappings[0]?.slot).toBe('pages');
    expect(result.replyMapping.mappings[0]?.diagnosticIds).toEqual(['BR-303:11:18', 'BR-303:20:27']);
  });
});
