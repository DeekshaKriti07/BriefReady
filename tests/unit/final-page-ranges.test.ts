import { expect, it } from 'vitest';
import { analyze } from '../../src/engine/analyze';
import spec from '../fixtures/briefready.fixtures.json';

it.each([
  [spec.numbersAndWords.find(f=>f.id==='NUM-2')!.input,'5 to 7 pages'],
  ['Build a website with 5-7 pages','5-7 pages'],
  ['Build a website with 5–7 pages','5–7 pages'],
])('keeps the complete page range unresolved: %s', (source, quote) => {
  const result=analyze(source);
  expect(result.brief.fields.find(f=>f.slot==='pages')?.status).toBe('unresolved');
  const start=source.indexOf(quote);
  expect(result.diagnostics).toContainEqual(expect.objectContaining({
    slot:'pages',status:'warning',quote:{text:quote,start,end:start+quote.length},
  }));
});
