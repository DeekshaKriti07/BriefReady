import { expect, it } from 'vitest';
import spec from '../fixtures/briefready.fixtures.json';
import allowlist from '../fixtures/final-audit-allowlist.json';
import { analyze } from '../../src/engine/analyze';
import { applyPatch } from '../../src/patch/apply';
import { formatQuestions } from '../../src/ui/exports';
import type { Analysis } from '../../src/contract/schemas';

const aliases: Record<string,string> = { visual_style:'style', content_provider:'contentOwner', definition_of_done:'done', budget_basis:'budget' };
const slot = (key:string) => aliases[key] ?? key;
const pack={pack:'website'} as const;
const convert = (s:string) => s.replace(/[“”]/g,'"').replace(/[‘’]/g,"'");
const ready = (r:Analysis) => ({settled:r.settled,total:r.total,percent:Math.round(r.settled/r.total*100),status:r.gate});
const field = (r:Analysis,key:string) => r.brief.fields.find(f=>f.slot===slot(key));
const verify = (r:Analysis,source:string) => {
 expect(r.source).toBe(source);
 for(const d of r.diagnostics) if(d.quote)expect(source.slice(d.quote.start,d.quote.end)).toBe(d.quote.text);
 for(const f of r.brief.fields){
  if(f.status==='unresolved'){expect(f.value).toBe('To be confirmed');continue;}
  const quotes=f.evidenceIds.map(id=>r.diagnostics.find(d=>d.id===id)?.quote?.text);
  expect(quotes.every(Boolean)).toBe(true);
  expect([quotes.join(', '),...quotes]).toContain(f.value);
 }
};
const patch = (source:string,reply:string,owner=false) => applyPatch({source,reply,replyAuthor:'client',options:{...pack,declaredContentOwner:owner},declareReplyContentOwner:owner});
const initial = spec.acceptance.input;
const v2 = () => patch(initial,spec.replyLoop.v2.reply,true);
const reports:string[]=[];
const outstanding:string[]=[];
function fixture(id:string, run:()=>void, browserPending=false){
 try {
  run();
  reports.push(`${id}: PASS${browserPending?' (engine only; browser pending)':''}`);
 } catch(error) {
  outstanding.push(id);
  const entry=allowlist.find(item=>item.id===id);
  reports.push(`${id}: ${entry?.status??'FAIL'} — ${error instanceof Error?error.message.split('\n')[0]:String(error)}`);
 }
}
it('audits every final fixture and reports outstanding discrepancies',()=>{
 fixture(spec.acceptance.id,()=>{
  const a=analyze(initial,pack);
  verify(a,initial);
  for(const f of spec.acceptance.findings)expect(a.diagnostics).toContainEqual(expect.objectContaining({slot:slot(f.decision),status:f.label==='CONFIRMED'?'ok':'warning',quote:{text:f.quote,start:f.start,end:f.end}}));
  expect(ready(a)).toEqual(spec.acceptance.readiness);
  expect(a.questions.slice(0,5).map(q=>[q.slot,q.priority,convert(q.text)])).toEqual(spec.acceptance.rankedQuestions.map(q=>[slot(q.decision),q.priority,q.text]));
  expect(convert(formatQuestions(a,'chat'))).toBe(spec.acceptance.chatCopy);
  expect(a.diagnostics.filter(d=>d.status==='error').map(d=>d.slot).sort()).toEqual(spec.acceptance.missing.map(slot).sort());
 });
 fixture(spec.replyLoop.v2.id,()=>{
  const p=v2();
  verify(p.analysis,initial+'\n'+spec.replyLoop.v2.reply);
  expect(ready(p.analysis)).toEqual(spec.replyLoop.v2.readiness);
  for(const item of spec.replyLoop.v2.newlySettled)expect(field(p.analysis,item.decision)?.value).toContain(item.mustContainQuote);
  expect([...p.blockers].sort()).toEqual(spec.replyLoop.v2.blockers.map(slot).sort());
  expect(p.fieldChanges.map(c=>c.slot).sort()).toEqual(spec.replyLoop.v2.diffMustList.map(slot).sort());
  expect(p.fieldChanges.every(c=>Boolean(c.reason))).toBe(true);
 });
 fixture(spec.replyLoop.v3.id,()=>{
  const p=patch(v2().source,spec.replyLoop.v3.reply,true);
  verify(p.analysis,v2().source+'\n'+spec.replyLoop.v3.reply);
  expect(ready(p.analysis)).toEqual(spec.replyLoop.v3.readiness);
  const f=field(p.analysis,'features')!;
  expect(f.evidenceIds.length).toBeGreaterThan(1);
 });
 fixture(spec.replyLoop.noProgressReply.id,()=>{
  const p=patch(initial,spec.replyLoop.noProgressReply.reply);
  expect(p.analysis.settled).toBe(analyze(initial,pack).settled);
  expect(p.analysis.gate).toBe('BLOCKED');expect(p.fieldChanges).toEqual([]);
 });
 for(const row of spec.readinessMath)fixture(`readinessMath.${row.settled}`,()=>expect(Math.round(row.settled/row.total*100)).toBe(row.percent));
 for(const row of spec.priorityMath.rows)fixture(`priorityMath.${row.decision}`,()=>expect(10*row.severity+3*row.importance+2*row.dependents).toBe(row.priority));
 for(const row of [...spec.hedges,...spec.negations])fixture(row.id,()=>{
  const a=analyze(row.input,pack);verify(a,row.input);
  for(const key of row.mustNotConfirm)expect(field(a,key)?.status).toBe('unresolved');
  if('expectContradictionOrUnclear' in row)expect(a.conflicts.length>0||a.diagnostics.some(d=>d.slot==='pages'&&d.status==='warning')).toBe(true);
  if('deliverableExpected' in row)expect(field(a,'deliverable')?.status).toBe('settled');
 });
 for(const row of spec.relativeDates)if(row.id&&row.input)fixture(row.id,()=>{
  const a=analyze(row.input,pack);verify(a,row.input);
  expect(field(a,'deadline')?.value).not.toMatch(/\b\d{4}-\d{2}-\d{2}\b/);
  if(row.id==='DATE-4')expect(field(a,'deadline')?.status).toBe('unresolved');
 });
 for(const row of spec.numbersAndWords)fixture(row.id,()=>{
  const a=analyze(row.input,pack);verify(a,row.input);
  if(row.id==='NUM-2')expect(field(a,'pages')?.status).toBe('unresolved');
  else expect(field(a,'pages')?.value).toBe('five pages');
 });
 for(const row of spec.contradictions)fixture(row.id,()=>{
  const a=analyze(row.input,pack);verify(a,row.input);
  const quotes=a.diagnostics.filter(d=>d.ruleId==='BR-402'||d.ruleId==='BR-403').flatMap(d=>[
   d.quote?.text??'',...d.trace.flatMap(trace=>[...trace.matchAll(/at \[(\d+), (\d+)\)/g)].map(m=>row.input.slice(Number(m[1]),Number(m[2])))),
  ]).join(' ');
  for(const quote of row.expect.alertShowsBothQuotes)expect(quotes).toContain(quote);
 });
 for(const row of spec.adversarialText)fixture(row.id,()=>{
  const a=analyze(row.input,pack);verify(a,row.input);
  expect(a.gate).toBe('BLOCKED');
  if(row.expect.settledCount!==undefined)expect(a.settled).toBe(row.expect.settledCount);
  if(row.expect.confirmedFindings!==undefined)expect(a.diagnostics.filter(d=>d.status==='ok')).toHaveLength(row.expect.confirmedFindings);
  if(row.expect.unclearReason)expect(a.diagnostics.some(d=>d.status==='warning'&&d.ruleId==='BR-000')).toBe(true);
 });
 for(const row of spec.xss)if(row.id&&row.input)fixture(row.id,()=>{
  const input=row.input!;
  verify(analyze(input,pack),input);
  verify(patch(initial,input).analysis,initial+'\n'+input);
 },true);
 for(const row of spec.unicodeAndOffsets)if(row.id&&row.input)fixture(row.id,()=>{
  const a=analyze(row.input!,pack);verify(a,row.input!);
  if(row.id==='UNI-5'||row.id==='UNI-6')expect(field(a,'deliverable')?.value).toBe('website');
 });
 fixture(spec.complete.id,()=>{
  const a=analyze(spec.complete.input,{...pack,declaredContentOwner:true});
  verify(a,spec.complete.input);
  expect(a.settled).toBe(spec.complete.expect.settledCount);
  expect(a.gate).toBe(spec.complete.expect.readiness.status);
 });
 for(const row of spec.deletionTest)fixture(row.id,()=>{
  const a=analyze(row.input,{...pack,declaredContentOwner:true});verify(a,row.input);
  expect(a.settled).toBe(row.expect.settledCount);
  expect(a.brief.fields.filter(f=>f.status==='unresolved').map(f=>f.slot)).toEqual(row.expect.notSettled.map(slot));
 });
 for(const row of spec.generated)if(row.id&&row.generate)fixture(row.id,()=>{
  const source=row.generate!.unit.repeat(row.generate!.times);
  function serialize(){try{const a=analyze(source,pack);verify(a,source);return JSON.stringify(a);}catch(err){return (err as Error).message;}}
  const out=serialize();expect(serialize()).toBe(out);
  if(!source.trim())expect(out).toBe('Paste a project request first.');
  else if(source.length>50_000)expect(out).toBe('Keep the complete request within 50,000 characters.');
  else expect(JSON.parse(out).source).toBe(source);
 },true);
 for(const row of spec.pasted)fixture(row.id,()=>verify(analyze(row.input,pack),row.input));
 reports.push('storage.optionA: BROWSER ONLY (trust-persistence.spec.ts)','storage.optionB: N/A (Option A selected)');
 console.log(reports.join('\n'));
 expect(outstanding.sort()).toEqual(allowlist.map(item=>item.id).sort());
});
it('blocks freeze verification when fixture discrepancies remain',()=>{
 if(process.env.BRIEFREADY_FREEZE==='1')expect(allowlist, 'Clear all fixture discrepancies before freeze').toEqual([]);
});
