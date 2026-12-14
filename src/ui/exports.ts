import {
  AnalysisSchema,
  ExtractionProvenanceSchema,
  findPdfPagesForSpan,
  JsonExportSchema,
} from '../contract/schemas';
import type { Analysis, DecisionRecord, ExtractionProvenance, JsonExport } from '../contract/schemas';
import { evidenceExcerpt, splitVerifiedChecklist, verifiedFieldEvidence } from './workspace-model';
import type { SessionRevision } from '../history/session-history';
const labels:Record<string,string>={deliverable:'Deliverable',pages:'Pages',features:'Features',contentOwner:'Content owner',deadline:'Deadline',done:'Definition of done',budget:'Budget stated'};
export interface ReviewedDraftSnapshot {
 fields: Array<{ slot: string; value: string; edited: boolean }>;
 items: Array<{ value: string; edited: boolean; checked: boolean }>;
 freeform?: string;
}
function formatReviewedSections(
 r:Analysis,
 draft?:ReviewedDraftSnapshot,
 decisionHistory:readonly DecisionRecord[]=[],
 revisions:readonly SessionRevision[]=[],
):{
 statusLine:string;
 limitationLine:string;
 briefLines:string[];
 freeformText?:string;
 checklistLines:string[];
 questionLines:string[];
 blockerLines:string[];
 conflictLines:string[];
 revisionLines:string[];
 sourceLines:string[];
}{
 const byId=new Map(r.diagnostics.map(d=>[d.id,d]));
 const gateText=r.gate==='READY'?'READY FOR REVIEW':'BLOCKED';
 const scoreText=r.completenessScore!==undefined?` · completenessScore: ${r.completenessScore}/100 (verified required weight / total required weight × 100)`:'';
 const statusLine=`${gateText} — ${r.settled} of ${r.total} required decisions settled | ${Math.round(r.settled/r.total*100)}%${scoreText}`;
 const limitationLine='Readiness is guidance, not project approval, cost estimate, feasibility certification, or sign-off.';
 const draftBySlot=new Map((draft?.fields??[]).map(f=>[f.slot,f]));
 const briefLines=r.brief.fields.flatMap(f=>{
  const label=labels[f.slot]??f.slot;
  const manual=draftBySlot.get(f.slot);
  if(manual?.edited){
   return `${label}: ${manual.value.trim()||'To be confirmed'} [Filled by you — not verified evidence]`;
  }
  if(f.status==='settled'){
   const verified=verifiedFieldEvidence(r,f.slot,f.evidenceIds);
   if(!verified.length)return `${label}: To be confirmed`;
   if(verified.length>1)return verified.map(d=>`${label}: ${evidenceExcerpt(d)} [Verified]`);
   const loc=verified.map(d=>`“${d.quote!.text}” [${d.quote!.start}, ${d.quote!.end})${d.sourceId?` from ${d.sourceId}`:""}`).join(', ');
   return `${label}: ${f.value} [Verified${loc?`: ${loc}`:''}]`;
  }
  return `${label}: To be confirmed`;
 });
 const checklistLines=(draft?.items.length?draft.items:splitVerifiedChecklist(r).map(c=>({value:c.text,edited:false,checked:false}))).map(item=>`[${item.checked?'x':' '}] ${item.value.trim()||'To be confirmed'} [${item.edited?'Filled by you':'Verified'}]`);
 const questionLines=r.questions.length?r.questions.map((q,i)=>`${i+1}. [Priority ${q.priority}] ${q.text}`):['No unanswered configured decision questions.'];
 const blockerLines=r.blockers.length?r.blockers.map(id=>{
  const d=byId.get(id);
  return labels[id]??(d?.quote?`Human read needed: “${d.quote.text}” [${d.quote.start}, ${d.quote.end})`:id);
 }):['None'];
 const conflictLines:string[]=[];
 if(!r.conflicts.length){
  conflictLines.push('No conflicts detected by current rules.');
 }else{
  for(const conflict of r.conflicts){
   const claims=conflict.evidence.map(e=>`“${e.quote.text}” [${e.quote.start}, ${e.quote.end})`).join(' vs ');
   const records=decisionHistory.filter(d=>d.conflictId===conflict.id);
   const latest=records.at(-1);
   const activeText=latest?.status==='selected'&&latest.quote?`Selected “${latest.quote.text}” [${latest.quote.start}, ${latest.quote.end})`:'Unresolved';
   conflictLines.push(`${labels[conflict.slot]??conflict.slot}: ${claims} — ${activeText}`);
   for(const rec of records){
    conflictLines.push(rec.status==='selected'&&rec.quote?`  - rev ${rec.revision}: Selected “${rec.quote.text}” [${rec.quote.start}, ${rec.quote.end})`:`  - rev ${rec.revision}: Cleared choice`);
   }
  }
 }
 const revisionLines=revisions.length?revisions.map(rev=>`v${rev.version} (${rev.kind}): ${rev.analysis.settled}/${rev.analysis.total} settled · ${rev.analysis.gate==='READY'?'READY FOR REVIEW':'BLOCKED'}`):[`v1 (analysis): ${r.settled}/${r.total} settled · ${gateText}`];
 const sourceLines=(r.sources?.length?r.sources:[{id:'src:active',role:'request',format:'text',eligibility:'accepted'}]).map(src=>`${src.id} (${src.role}, ${src.format}) — ${src.eligibility}`);
 return{statusLine,limitationLine,briefLines,freeformText:draft?.freeform,checklistLines,questionLines,blockerLines,conflictLines,revisionLines,sourceLines};
}
export function formatReviewedMarkdown(
 r:Analysis,
 draft?:ReviewedDraftSnapshot,
 decisionHistory:readonly DecisionRecord[]=[],
 revisions:readonly SessionRevision[]=[],
):string{
 const s=formatReviewedSections(r,draft,decisionHistory,revisions);
 const parts=[
  '# BriefReady Reviewed Brief','',
  `**Status:** ${s.statusLine}`,
  s.limitationLine,'',
  '## Brief',
  ...s.briefLines.map(line=>`- ${line}`),'',
  ...(s.freeformText!==undefined?['## Free-form draft [Filled by you — not verified evidence]','',s.freeformText,'']:[]),
  '## Deliverables checklist',
  ...s.checklistLines.map(line=>`- ${line}`),'',
  '## Clarification questions',
  ...s.questionLines,'',
  '## Blockers',
  ...s.blockerLines.map(line=>`- ${line}`),'',
  '## Conflict decisions and history',
  ...s.conflictLines.map(line=>line.startsWith('  ')?line:`- ${line}`),'',
  '## Revision summary',
  ...s.revisionLines.map(line=>`- ${line}`),'',
  '## Sources',
  ...s.sourceLines.map(line=>`- ${line}`),
 ];
 return `${parts.join('\n')}\n`;
}
export function formatReviewedText(
 r:Analysis,
 draft?:ReviewedDraftSnapshot,
 decisionHistory:readonly DecisionRecord[]=[],
 revisions:readonly SessionRevision[]=[],
):string{
 const s=formatReviewedSections(r,draft,decisionHistory,revisions);
 const parts=[
  'BRIEFREADY REVIEWED BRIEF',
  `Status: ${s.statusLine}`,
  s.limitationLine,'',
  'BRIEF',
  ...s.briefLines,'',
  ...(s.freeformText!==undefined?['FREE-FORM DRAFT [Filled by you — not verified evidence]',s.freeformText,'']:[]),
  'DELIVERABLES CHECKLIST',
  ...s.checklistLines,'',
  'CLARIFICATION QUESTIONS',
  ...s.questionLines,'',
  'BLOCKERS',
  ...s.blockerLines,'',
  'CONFLICT DECISIONS AND HISTORY',
  ...s.conflictLines,'',
  'REVISION SUMMARY',
  ...s.revisionLines,'',
  'SOURCES',
  ...s.sourceLines,
 ];
 return `${parts.join('\n')}\n`;
}
/** View-only annotations: never promoted into contract fields, evidence or readiness. */
export function buildBriefText(r:Analysis):string{
 const verified=(slot:string)=>r.diagnostics.filter(d=>d.slot===slot&&d.status==='warning'&&d.quote&&r.source.slice(d.quote.start,d.quote.end)===d.quote.text);
 const lines=r.brief.fields.map(f=>{
  const hasExplicitDate=r.diagnostics.some(d=>d.ruleId==='BR-302'&&d.quote);
  const urgency=f.slot==='deadline'&&f.status==='unresolved'?verified('deadline').find(d=>d.ruleId==='BR-203')?.quote:undefined;
  return `${labels[f.slot]??f.slot}: ${f.value}${urgency?` (client wrote “${urgency.text}”; ${hasExplicitDate?'deadline remains unconfirmed':'no explicit date'})`:''}`;
 });
 const style=[...new Set(verified('style').flatMap(d=>d.quote?[d.quote.text]:[]))];
 return ['PROJECT BRIEF',...lines,`Visual style: To be confirmed${style.length?` (client wrote ${style.map(text=>`“${text}”`).join(', ')}; advisory)`:' (advisory)'}`,'','DELIVERABLES CHECKLIST',...r.brief.checklist.map(c=>`[ ] ${c.text}`)].join('\n');
}
/** Explicitly exports the same top five shown initially, without answering them. */
export function formatQuestions(r:Analysis,format:'chat'|'markdown'|'text'):string{
 const items=r.questions.slice(0,5).map((q,i)=>`${i+1}. ${q.text}`);
 const lines=items.join('\n');
 if(!lines)return 'No unanswered configured decision questions. Review any human-read blockers separately.';
 if(format==='chat'&&r.packId==='website'&&r.brief.fields.some(f=>f.slot==='deliverable'&&f.status==='settled'&&f.value.toLowerCase()==='website')){
  const chatItems = items.map(item => item.replace(/^(\d+)\./, '$1)').replace('How will we both know it is finished?', "How will we both know it's finished?"));
  return `Hi! Before I start on your website, a few quick questions: ${chatItems.join(' ')}`;
 }
 return (format==='chat'?'To clarify your request:\n\n':format==='markdown'?'## Clarification questions\n\n':'')+lines;
}
/** Builds a deterministic, Zod-validated export from the original verified analysis and optional provenance. */
export function buildJsonExport(
  r:Analysis,
  provenance?:ExtractionProvenance,
  decisionHistory?:readonly DecisionRecord[],
):JsonExport{
 const validated=AnalysisSchema.parse(r);
 const parsedProvenance=provenance?ExtractionProvenanceSchema.parse(provenance):undefined;
 const sourceProvenance=parsedProvenance?.format==='pdf'&&parsedProvenance.pdf&&!validated.diagnostics.some(d=>d.sourceId&&d.sourceId!=='src:request:1')?{
  format:'pdf' as const,
  pageCount:parsedProvenance.pdf.pageCount,
  pages:parsedProvenance.pdf.pages,
  evidencePages:validated.diagnostics.flatMap(d=>d.quote?[{
   diagnosticId:d.id,
   quote:d.quote,
   pages:findPdfPagesForSpan(d.quote,parsedProvenance.pdf!.pages),
  }]:[]),
 }:undefined;
 return JsonExportSchema.parse({
  schemaVersion:'1.2.0',
  packId:validated.packId,
  ...(validated.packVersion?{packVersion:validated.packVersion}:{}),
  ...(validated.declaredProjectType?{declaredProjectType:validated.declaredProjectType}:{}),
  ...(validated.completenessScore!==undefined?{completenessScore:validated.completenessScore}:{}),
  ...(validated.sources?{sources:validated.sources}:{}),
  source:validated.source,
  readiness:{settled:validated.settled,total:validated.total,gate:validated.gate},
  blockers:validated.blockers,
  brief:validated.brief,
  diagnostics:validated.diagnostics,
  ignored:validated.ignored,
  conflicts:validated.conflicts,
  decisionHistory:decisionHistory?[...decisionHistory]:(validated.decisionHistory??[]),
  questions:validated.questions,
  ...(sourceProvenance?{sourceProvenance}:{}),
 });
}
export function formatAnalysisJson(
  r:Analysis,
  provenance?:ExtractionProvenance,
  decisionHistory?:readonly DecisionRecord[],
):string{
 return `${JSON.stringify(buildJsonExport(r,provenance,decisionHistory),null,2)}\n`;
}
