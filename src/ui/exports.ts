import {
  AnalysisSchema,
  ExtractionProvenanceSchema,
  findPdfPagesForSpan,
  JsonExportSchema,
} from '../contract/schemas';
import type { Analysis, DecisionRecord, ExtractionProvenance, JsonExport } from '../contract/schemas';
const labels:Record<string,string>={deliverable:'Deliverable',pages:'Pages',features:'Features',contentOwner:'Content owner',deadline:'Deadline',done:'Definition of done',budget:'Budget stated'};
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
 const lines=r.questions.slice(0,5).map((q,i)=>`${i+1}. ${q.text}`).join('\n');
 if(!lines)return 'No unanswered configured decision questions. Review any human-read blockers separately.';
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
 const sourceProvenance=parsedProvenance?.format==='pdf'&&parsedProvenance.pdf?{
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
