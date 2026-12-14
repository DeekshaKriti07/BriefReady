import { expect, it } from 'vitest';
import { analyze } from '../../src/engine/analyze';
import spec from '../fixtures/briefready.fixtures.json';

const cases = [
 ['I will provide all text and photos','I will provide a budget'],
 ['We will provide content','We will provide a quote'],
 ["I'll supply photos","I'll supply a schedule"],
 ['I can provide text','I can provide a budget'],
 ["We'll send photos","We'll send a quote"],
];
it.each(cases)('recognizes content wording %s while rejecting an unrelated object', (pass,fail) => {
 for (const pack of ['website','general'] as const) {
  const options={pack,declaredContentOwner:true};
  expect(analyze(pass,options).diagnostics).toContainEqual(expect.objectContaining({ruleId:'BR-305',status:'ok',quote:{text:pass,start:0,end:pass.length}}));
  expect(analyze(fail,options).brief.fields.find(f=>f.slot==='contentOwner')?.status).toBe('unresolved');
 }
});
it('settles the complete fixture fields and leaves exactly the removed field open for every deletion', () => {
 const opts={pack:'website',declaredContentOwner:true} as const;
 const complete=analyze(spec.complete.input,opts);
 expect(complete.settled).toBe(7);
 const names:Record<string,string>={content_provider:'contentOwner',definition_of_done:'done',budget_basis:'budget'};
 for(const row of spec.deletionTest){
  const r=analyze(row.input,opts);
  expect(r.settled,row.id).toBe(6);
  expect(r.brief.fields.filter(f=>f.status==='unresolved').map(f=>f.slot),row.id).toEqual([names[row.removedDecision]??row.removedDecision]);
 }
});
