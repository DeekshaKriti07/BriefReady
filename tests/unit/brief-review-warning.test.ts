import { expect, it } from 'vitest';
import { analyze } from '../../src/engine/analyze';
import { hasLaterNegation } from '../../src/ui/workspace-model';

it('flags polished as advisory while keeping only website as the deliverable', () => {
  const result = analyze('A polished website for an imaginary chalk museum.', {pack:'website'});
  expect(result.brief.fields.find(field => field.slot === 'deliverable')?.value).toBe('website');
  expect(result.diagnostics).toContainEqual(expect.objectContaining({
    slot:'style', status:'warning', quote:{text:'polished',start:2,end:10},
  }));
});

it('preserves the original acceptance evidence and settled percentage', () => {
  const result = analyze('Build a modern website quickly');
  for (const [text,start,end,status] of [
    ['modern',8,14,'warning'], ['website',15,22,'ok'], ['quickly',23,30,'warning'],
  ]) expect(result.diagnostics).toContainEqual(expect.objectContaining({status,quote:{text,start,end}}));
  expect([result.settled,result.total,Math.round(result.settled/result.total*100)]).toEqual([1,7,14]);
});

it('warns on a later quoted negation without changing the settled field or count', () => {
  const result = analyze('Website for a fictional bookmark shop. 6 pages. We no longer need 6 pages.');
  const pages = result.brief.fields.find(field => field.slot === 'pages')!;
  expect(pages).toMatchObject({status:'settled',value:'6 pages'});
  expect(result.settled).toBe(2);
  expect(hasLaterNegation(result,pages.slot,pages.evidenceIds)).toBe(true);
  const positive = analyze('Website for a fictional bookmark shop. 6 pages.');
  const positivePages = positive.brief.fields.find(field => field.slot === 'pages')!;
  expect(hasLaterNegation(positive,positivePages.slot,positivePages.evidenceIds)).toBe(false);
});
