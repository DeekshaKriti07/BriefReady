import { describe,expect,it } from 'vitest';
import { analyze } from '../../src/engine/analyze';
import { assertZeroInvention } from '../helpers/oracles';
const source='hey! need a website 4 my shop, simple but with shop + blog + login maybe?? asap pls';
describe('M4 — user-supplied Example 3, fixed golden expectations',()=>{
 it('is 83 UTF-16 units and emits exactly the specified ten diagnostics',()=>{
  expect(source).toHaveLength(83);const r=analyze(source);
  expect(r.diagnostics.map(d=>[d.ruleId,d.status,d.quote&&[d.quote.text,d.quote.start,d.quote.end]])).toEqual([
   ['BR-000','warning',['4 my shop',20,29]],['BR-101','ok',['website',12,19]],
   ['BR-201','warning',['simple',31,37]],['BR-203','warning',['asap',75,79]],
   ['BR-302','error',undefined],['BR-303','error',undefined],
   ['BR-304','warning',['shop + blog + login maybe??',47,74]],
   ['BR-305','error',undefined],['BR-306','error',undefined],['BR-307','error',undefined],
  ]);
  expect(r.diagnostics.some(d=>d.ruleId==='BR-402')).toBe(false);
  expect([r.settled,r.total,r.gate]).toEqual([1,7,'BLOCKED']);
  expect(r).not.toHaveProperty('percent');
  expect(r.ignored.map(span=>span.text)).toEqual(['hey!','pls']);assertZeroInvention(source,r);
 });
 it('BR-402 retains the initial threshold: three is not over five; six is',()=>{
  expect(analyze('simple with a + b + c').diagnostics.some(d=>d.ruleId==='BR-402')).toBe(false);
  expect(analyze('simple with a + b + c + d + e + f').diagnostics.some(d=>d.ruleId==='BR-402')).toBe(true);
 });
});
