import { describe,expect,it } from 'vitest';
import { analyze } from '../../src/engine/analyze';
import { assertZeroInvention } from '../helpers/oracles';
const source='Build a modern website quickly';
describe('M2 independent oracle negative controls — deliberate corruptions, not corpus',()=>{
 it('V1 detects an incorrect source offset even when span length is unchanged',()=>{
  const result=analyze(source);const quote=result.diagnostics.find(d=>d.ruleId==='BR-101')?.quote;if(!quote)throw new Error('Missing fixture quote');
  quote.start++;quote.end++;expect(()=>assertZeroInvention(source,result)).toThrow();
 });
 it('V2 rejects a fabricated word in an otherwise settled brief field',()=>{
  const result=analyze(source);const field=result.brief.fields.find(f=>f.status==='settled');if(!field)throw new Error('Missing fixture field');
  field.value='fabricatedword';expect(()=>assertZeroInvention(source,result)).toThrow('Invented brief word');
 });
 it('V3 rejects an unresolved field with any alternative placeholder',()=>{
  const result=analyze(source);const field=result.brief.fields.find(f=>f.status==='unresolved');if(!field)throw new Error('Missing fixture hole');
  Reflect.set(field,'value','Unknown');expect(()=>assertZeroInvention(source,result)).toThrow();
 });
 it('V2 also guards checklist wording',()=>{
  const result=analyze(source);const item=result.brief.checklist[0];if(!item)throw new Error('Missing checklist item');
  item.text='fabricatedfeature';expect(()=>assertZeroInvention(source,result)).toThrow('Invented brief word');
 });
});
