import {z} from 'zod';
import {QuoteSchema,type Analysis,type PatchOutput,type Diagnostic} from '../contract/schemas';
import {tryAssertEvidence} from '../engine/evidence-guard';
export const slotLabels:Record<string,string>={deliverable:'Deliverable',audience:'Audience / recipient',pages:'Pages',features:'Features',contentOwner:'Content owner',deadline:'Deadline',done:'Definition of done',budget:'Budget stated',style:'Style'};
export type ReviewFilter='all'|Diagnostic['status'];
export const matchesFilter=(finding:Diagnostic,filter:ReviewFilter):boolean=>filter==='all'||finding.status===filter;
export function evidenceSource(analysis:Analysis,sourceId?:string){
 return sourceId ? analysis.sources?.find(source=>source.id===sourceId) : {id:'src:active',text:analysis.source,eligibility:'accepted' as const,pages:undefined,filename:undefined};
}
export function verifiedFieldEvidence(analysis:Analysis,slot:string|undefined,ids:string[]):Diagnostic[]{
 return analysis.diagnostics.filter(d=>{
  const source=evidenceSource(analysis,d.sourceId);
  return ids.includes(d.id)&&(slot===undefined||d.slot===slot)&&d.status==='ok'&&d.quote&&source&&tryAssertEvidence(source,{sourceId:source.id,quote:d.quote});
 });
}
const ConflictFeedSchema=z.array(z.strictObject({id:z.string().min(1),slot:z.string().min(1),evidence:z.array(z.strictObject({diagnosticId:z.string().min(1),sourceId:z.string().min(1).optional(),sourceRole:z.enum(['request','attachment','reply']).optional(),filename:z.string().optional(),quote:QuoteSchema})).min(2)}));
export type UIConflict=z.infer<typeof ConflictFeedSchema>[number];
export interface ConflictFeed {state:'unavailable'|'invalid'|'available';conflicts:UIConflict[]}
/** Display adapter only: never derives conflicts, picks a winner, or modifies readiness. */
export function conflictFeed(analysis:Analysis):ConflictFeed{
 const raw=(analysis as unknown as Record<string,unknown>).conflicts;
 if(raw===undefined)return {state:'unavailable',conflicts:[]};
 const parsed=ConflictFeedSchema.safeParse(raw);
 if(!parsed.success)return {state:'invalid',conflicts:[]};
 const valid=parsed.data.every(c=>{
  const field=analysis.brief.fields.find(f=>f.slot===c.slot);
  const active=analysis.decisionHistory?.filter(d=>d.conflictId===c.id).sort((a,b)=>b.revision-a.revision)[0];
  const fieldOk=field?.status==='unresolved'||(field?.status==='settled'&&active?.status==='selected'&&active.selectedDiagnosticId===field.evidenceIds[0]);
  return fieldOk&&c.evidence.every(e=>{
   const d=analysis.diagnostics.find(d=>d.id===e.diagnosticId);
   return d?.slot===c.slot&&d.quote?.start===e.quote.start&&d.quote?.end===e.quote.end&&d.quote?.text===e.quote.text&&evidenceSource(analysis,e.sourceId)?.text.slice(e.quote.start,e.quote.end)===e.quote.text;
  });
 });
 return valid?{state:'available',conflicts:parsed.data}:{state:'invalid',conflicts:[]};
}
const MappingSchema=z.discriminatedUnion('status',[
 z.strictObject({status:z.literal('mapped'),confidence:z.enum(['exact','candidate','needs_choice','unmapped']).optional(),reason:z.string().min(1).optional(),mappings:z.array(z.strictObject({slot:z.string(),questionRuleId:z.string(),diagnosticIds:z.array(z.string()).min(1)})).min(1),unresolved:z.array(z.strictObject({slot:z.string().min(1),diagnosticIds:z.array(z.string()).min(1),reason:z.enum(['ambiguous','conflict'])})).min(1).optional()}),
 z.strictObject({status:z.literal('ambiguous'),confidence:z.enum(['exact','candidate','needs_choice','unmapped']).optional(),reason:z.string().min(1).optional(),candidateSlots:z.array(z.string()).min(1),diagnosticIds:z.array(z.string()).min(1)}),
 z.strictObject({status:z.literal('unmapped'),confidence:z.enum(['exact','candidate','needs_choice','unmapped']).optional(),reason:z.string().min(1).optional(),diagnosticIds:z.array(z.string())}),
]);
export function replyFeed(patch:PatchOutput,before:Analysis):{state:'unavailable'|'invalid'|'available';mapping?:z.infer<typeof MappingSchema>}{
 const raw=(patch as unknown as Record<string,unknown>).replyMapping;
 if(raw===undefined)return {state:'unavailable'};
 const parsed=MappingSchema.safeParse(raw);if(!parsed.success)return {state:'invalid'};
 const m=parsed.data,ids=m.status==='mapped'?[...m.mappings.flatMap(x=>x.diagnosticIds),...(m.unresolved??[]).flatMap(x=>x.diagnosticIds)]:m.diagnosticIds;
 const conflictIds = new Set(patch.analysis.conflicts
  .filter(conflict => conflict.evidence.some(item => (!item.sourceId || item.sourceId==='src:request:1') && item.quote.start>=before.source.length+1))
  .flatMap(conflict => conflict.evidence.map(item => item.diagnosticId)));
 const inReply=patch.source.startsWith(before.source+'\n')&&ids.every(id=>{
  const diagnostic=patch.analysis.diagnostics.find(d=>d.id===id);
  const q=diagnostic?.quote;
  const source=evidenceSource(patch.analysis,diagnostic?.sourceId);
  return q&&source?.eligibility==='accepted'&&source.text.slice(q.start,q.end)===q.text&&
   (conflictIds.has(id)||((!diagnostic?.sourceId||diagnostic.sourceId==='src:request:1')&&q.start>=before.source.length+1));
 });
 if(!inReply)return {state:'invalid'};
 if(m.status==='mapped'&&!m.mappings.every(item=>[...before.questions,...patch.analysis.questions].some(q=>q.slot===item.slot&&q.ruleId===item.questionRuleId)&&patch.brief.fields.some(f=>f.slot===item.slot&&f.status==='settled')&&item.diagnosticIds.every(id=>patch.analysis.diagnostics.some(d=>d.id===id&&d.slot===item.slot&&d.status==='ok'))))return {state:'invalid'};
 return {state:'available',mapping:m};
}
export interface DraftField {slot:string;value:string;generated:string;edited:boolean;evidenceIds:string[]}
export function evidenceExcerpt(diagnostic: Diagnostic): string {
 const quote = diagnostic.quote!;
 return `“${quote.text}” [${quote.start}, ${quote.end})${diagnostic.sourceId ? ` from ${diagnostic.sourceId}` : ''}`;
}
export function draftFields(analysis:Analysis):DraftField[]{
 return analysis.brief.fields.map(field=>{
  const spans=verifiedFieldEvidence(analysis,field.slot,field.evidenceIds);
  const value=field.status==='settled'?(spans.length>1?spans.map(d=>d.quote!.text).join('\n'):field.value):'';
  return {slot:field.slot,value,generated:value,edited:false,evidenceIds:[...field.evidenceIds]};
 });
}
export function splitVerifiedChecklist(analysis:Analysis):Analysis['brief']['checklist']{
 return analysis.brief.checklist.flatMap(item=>{
  const spans=verifiedFieldEvidence(analysis,undefined,item.evidenceIds);
  return spans.length>1?spans.map(span=>({text:span.quote!.text,evidenceIds:[span.id]})):[item];
 });
}
export function draftFieldText(field:DraftField,analysis?:Analysis):string{
 const label=slotLabels[field.slot]??field.slot;
 const spans=analysis&&!field.edited?verifiedFieldEvidence(analysis,field.slot,field.evidenceIds):[];
 if(spans.length>1)return `${label}:\n${spans.map(evidenceExcerpt).join('\n')}`;
 return `${label}: ${field.value||'To be confirmed'}${field.edited?' [Filled by you; not verified evidence]':''}`;
}


export function hasLaterNegation(analysis: Analysis, slot: string, evidenceIds: string[]): boolean {
 const confirmed = verifiedFieldEvidence(analysis, slot, evidenceIds);
 return analysis.diagnostics.some(later => {
  const quote = later.quote;
  if (later.slot !== slot || later.status !== 'warning' || later.polarity !== 'negated' || !quote) return false;
  const source = evidenceSource(analysis, later.sourceId);
  if (source?.eligibility !== 'accepted' || source.text.slice(quote.start, quote.end) !== quote.text) return false;
  return confirmed.some(earlier => earlier.sourceId === later.sourceId && earlier.quote &&
   earlier.quote.end <= quote.start && earlier.quote.text.toLowerCase() === quote.text.toLowerCase());
 });
}
