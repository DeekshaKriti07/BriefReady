import { describe,expect,it } from 'vitest';
import fc from 'fast-check';
import { applyPatch } from '../../src/patch/apply';
import { assertZeroInvention } from '../helpers/oracles';
// Property generators only. No client requests, interviews, or corpus samples.
for(const pack of ['website','general'] as const){
 describe(`M3 information-only patch properties — ${pack}, NOT corpus`,()=>{
  it('100 generated additions never reduce settled decisions; all changes are explained',()=>{
   fc.assert(fc.property(fc.integer({min:1,max:28}),fc.integer({min:1,max:9999}),fc.boolean(),(day,n,alreadyHasDeadline)=>{
    const source=alreadyHasDeadline?`website\nNeed by ${day} Dec`:'website';
    const reply=alreadyHasDeadline?`${n} rupees`:`Need by ${day} Dec`;
    const p=applyPatch({source,reply,replyAuthor:'client',options:{pack}});
    expect(p.afterSettled).toBeGreaterThanOrEqual(p.beforeSettled);expect(p.deltaPoints).toBeGreaterThanOrEqual(0);
    for(const id of [...p.added,...p.removed,...p.changed])expect(p.explanations.some(e=>e.diagnosticId===id&&e.reason.length>0)).toBe(true);
    assertZeroInvention(p.source,p.analysis);
   }),{seed:20261206,numRuns:100});
  });
 });
}
