import { describe, expect, it } from 'vitest';
import { applyPatch } from '../../src/patch/apply';

describe('client reply to question mapping', () => {
  it('maps one confirmed reply answer to its open question', () => {
    const result = applyPatch({ source: 'website', reply: '5 pages', replyAuthor: 'client' });
    expect(result.replyMapping).toMatchObject({
      status: 'mapped',
      confidence: 'exact',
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
    expect(result.replyMapping).toMatchObject({
      status: 'ambiguous',
      confidence: 'needs_choice',
      candidateSlots: ['deadline', 'style'],
      diagnosticIds: ['BR-201:8:14', 'BR-203:15:22'],
    });
    expect(result.afterSettled).toBe(result.beforeSettled);
  });

  it.each(['5 or 6 pages', '5 pages. 8 pages.'])(
    'keeps competing page answers ambiguous and Pages unresolved: %s',
    reply => {
      const result = applyPatch({ source: 'website', reply, replyAuthor: 'client' });
      expect(result.replyMapping.status).toBe('ambiguous');
      expect(result.analysis.brief.fields.find(field => field.slot === 'pages')?.status).toBe('unresolved');
      expect(result.afterSettled).toBe(result.beforeSettled);
    },
  );

  it('maps independent answers to separate applicable questions', () => {
    const result = applyPatch({ source: 'website', reply: '5 pages. Need by 20 Dec.', replyAuthor: 'client' });
    expect(result.replyMapping.status).toBe('mapped');
    if (result.replyMapping.status !== 'mapped') throw new Error('Expected mapped reply');
    expect(result.replyMapping.mappings.map(mapping => mapping.slot).sort()).toEqual(['deadline', 'pages']);
    expect(result.analysis.brief.fields.find(field => field.slot === 'pages')?.status).toBe('settled');
    expect(result.analysis.brief.fields.find(field => field.slot === 'deadline')?.status).toBe('settled');
  });

  it('maps an explicit answer while retaining the unclear portion of a mixed reply', () => {
    const result = applyPatch({ source: 'website', reply: '5 pages. soon.', replyAuthor: 'client' });
    expect(result.replyMapping.status).toBe('mapped');
    if (result.replyMapping.status !== 'mapped') throw new Error('Expected mapped reply');
    expect(result.replyMapping.mappings.map(mapping => mapping.slot)).toEqual(['pages']);
    expect(result.replyMapping.unresolved).toEqual([{ slot: 'deadline', diagnosticIds: ['BR-203:17:21'], reason: 'ambiguous' }]);
    expect(result.analysis.brief.fields.find(field => field.slot === 'pages')?.status).toBe('settled');
    expect(result.analysis.brief.fields.find(field => field.slot === 'deadline')?.status).toBe('unresolved');
  });

  it.each(['yes', 'sure', 'same as before'])('does not invent a mapping from an acknowledgement: %s', reply => {
    const result = applyPatch({ source: 'website', reply, replyAuthor: 'client' });
    expect(result.replyMapping.status).toBe('unmapped');
    expect(result.afterSettled).toBe(result.beforeSettled);
  });

  it('keeps unrecognized reply wording unmapped', () => {
    const result = applyPatch({ source: 'website', reply: 'quux', replyAuthor: 'client' });
    expect(result.replyMapping).toMatchObject({ status: 'unmapped', confidence: 'unmapped', diagnosticIds: ['BR-000:8:12'] });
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
