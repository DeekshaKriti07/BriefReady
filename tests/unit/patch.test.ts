import { describe,expect,it } from 'vitest';
import { applyPatch } from '../../src/patch/apply';
import { reviewRequest } from '../../src/patch/review';
import { PatchOutputSchema } from '../../src/contract/schemas';
import { assertZeroInvention } from '../helpers/oracles';
const source='Build a modern website quickly';
const reply="5 pages: home, about, services, contact, blog. Need by 20 Dec. I'll send text and photos.";
const input={source,reply,replyAuthor:'client' as const,declareReplyContentOwner:true};
describe('M3 — user-supplied Example 2 (golden expectations unchanged)',()=>{
 it('appends one newline without modifying either string: 30 + 1 + 89 = 120',()=>{
  const patch=applyPatch(input);expect(source).toHaveLength(30);expect(reply).toHaveLength(89);
  expect(patch.source).toBe(source+'\n'+reply);expect(patch.source).toHaveLength(120);
 });
 it('emits the exact required quotes in v2',()=>{
  const r=applyPatch(input).analysis;
  expect(r.diagnostics.find(d=>d.ruleId==='BR-303')?.quote).toEqual({text:'5 pages: home, about, services, contact, blog',start:31,end:76});
  expect(r.diagnostics.find(d=>d.ruleId==='BR-302')?.quote).toEqual({text:'Need by 20 Dec',start:78,end:92});
  expect(r.diagnostics.find(d=>d.ruleId==='BR-305')?.quote).toEqual({text:"I'll send text and photos",start:94,end:119});
 });
 it('changes the settled count from one to four while keeping exactly three blockers',()=>{
  const p=applyPatch(input);expect([p.beforeSettled,p.afterSettled,p.total]).toEqual([1,4,7]);
  expect(p).not.toHaveProperty('deltaPoints');expect(p.analysis).not.toHaveProperty('percent');expect(p.gate).toBe('BLOCKED');expect(p.blockers).toEqual(['features','done','budget']);
  expect(p.replyMapping.status).toBe('mapped');
 });
 it('explains each diagnostic and field change; validates output and V1–V3',()=>{
  const p=applyPatch(input);expect(PatchOutputSchema.safeParse(p).success).toBe(true);
  expect(p.added).toHaveLength(3);expect(p.removed.slice().sort()).toEqual(['BR-303:missing:','BR-305:missing:']);expect(p.changed).toHaveLength(0);
  const changes=[...p.added,...p.removed,...p.changed];expect(p.explanations.map(e=>e.diagnosticId).sort()).toEqual([...changes].sort());
  expect(p.fieldChanges.map(f=>f.slot).sort()).toEqual(['pages','deadline','contentOwner'].sort());
  assertZeroInvention(p.source,p.analysis);
 });
 it('does not silently confirm a content owner without the explicit declaration',()=>{
  const p=applyPatch({...input,declareReplyContentOwner:false});
  expect(p.afterSettled).toBe(3);expect(p.analysis.brief.fields.find(f=>f.slot==='contentOwner')?.value).toBe('To be confirmed');
 });
});
describe('M3 patch boundaries and review controls — synthetic mechanism tests, not corpus',()=>{
 it('rejects an undeclared reply author',()=>{
  expect(()=>applyPatch({...input,replyAuthor:'not-declared'})).toThrow('client');
 });
 it('rejects empty replies and a combined source longer than 50,000 UTF-16 units',()=>{
  expect(()=>applyPatch({...input,reply:' \n '})).toThrow();
  expect(()=>applyPatch({...input,source:'a'.repeat(49999),reply:'x'})).toThrow('50,000');
  expect(applyPatch({...input,source:'a'.repeat(49998),reply:'x'}).source).toHaveLength(50000);
 });
 it('retains whitespace verbatim instead of trimming or rewriting client text',()=>{
  const p=applyPatch({...input,source:'  website  ',reply:'  quux\n '});
  expect(p.source).toBe('  website  \n  quux\n ');assertZeroInvention(p.source,p.analysis);
 });
 it('allows repeated replies without losing the earlier source',()=>{
  const p=applyPatch(input);const next=applyPatch({source:p.source,reply:'features: shop + blog',replyAuthor:'client',options:p.options});
  expect(next.source.startsWith(p.source+'\n')).toBe(true);expect(next.afterSettled).toBe(5);expect(next.blockers).toEqual(['done','budget']);
 });
 it('keeps BR-000 blocking until each exact current diagnostic is read by you',()=>{
  const text="website\n5 pages\nfeatures: shop + blog\nI'll send text\nNeed by 20 Dec\ndone when accepted\n100 rupees\nquux";
  const before=reviewRequest({source:text,options:{declaredContentOwner:true}});
  expect(before.settled).toBe(before.total);expect(before.gate).toBe('BLOCKED');
  const residue=before.diagnostics.find(d=>d.ruleId==='BR-000');if(!residue)throw new Error('Missing residue');
  const after=reviewRequest({source:text,options:{declaredContentOwner:true},readByYouIds:[residue.id]});
  expect(after.gate).toBe('READY');expect(after.blockers).toEqual([]);expect(after.brief).toEqual(before.brief);expect(after.settled).toBe(after.total);
  expect(after.diagnostics.find(d=>d.id===residue.id)?.readByYou).toBe(true);
  expect(reviewRequest({source:text,options:{declaredContentOwner:true},readByYouIds:[]}).gate).toBe('BLOCKED');
 });
 it('acknowledgement is not confirmation and does not settle missing fields',()=>{
  const before=reviewRequest({source:'quux'});const id=before.diagnostics.find(d=>d.ruleId==='BR-000')?.id;
  const after=reviewRequest({source:'quux',readByYouIds:id?[id]:[]});expect(after.settled).toBe(0);expect(after.gate).toBe('BLOCKED');
  expect(after.diagnostics.find(d=>d.ruleId==='BR-000')?.status).toBe('warning');
 });
 it('does not promote an old owner statement when an unrelated reply contains no owner evidence',()=>{
  const p=applyPatch({source:"website. I'll send text",reply:'5 pages',replyAuthor:'client',declareReplyContentOwner:true});
  expect(p.analysis.brief.fields.find(f=>f.slot==='contentOwner')?.status).toBe('unresolved');
 });
 it('preserves old acknowledgements across appends but never acknowledges new residue',()=>{
  const before=reviewRequest({source:'website\nquux'});const id=before.diagnostics.find(d=>d.ruleId==='BR-000')?.id;if(!id)throw new Error('Missing residue');
  const p=applyPatch({source:before.source,reply:'zunknown',replyAuthor:'client',readByYouIds:[id]});
  expect(p.analysis.diagnostics.find(d=>d.id===id)?.readByYou).toBe(true);
  expect(p.analysis.diagnostics.find(d=>d.quote?.text==='zunknown')?.readByYou).toBe(false);
 });
 it('ignores stale/non-residue acknowledgement IDs',()=>{
  const r=reviewRequest({source,readByYouIds:['BR-000:999:1000','BR-101:15:22']});expect(r.settled).toBe(1);expect(r.blockers).toHaveLength(6);
  expect(r.diagnostics.find(d=>d.ruleId==='BR-101')?.readByYou).toBeUndefined();
 });
});
