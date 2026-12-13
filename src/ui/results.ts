import {renderStructuredBrief} from './structured-brief';
import {renderLedger,renderScopeChanges,renderReplyMapping} from './intelligence-panels';
import type {SessionRevision} from '../history/session-history';
import {evidenceSource,matchesFilter,type ReviewFilter} from './workspace-model';
import type { Analysis } from '../engine/analyze';
import { findPdfPagesForSpan } from '../contract/schemas';
import type { DecisionRecord, Diagnostic, ExtractionProvenance, PatchOutput, PdfPageSpan } from '../contract/schemas';
import { detail, get, node } from './dom';
import {formatAnalysisJson,formatQuestions} from './exports';
import {verifiedDiagnostics} from '../engine/verify';
const labels:Record<string,string>={deliverable:'Deliverable',pages:'Pages',features:'Features',contentOwner:'Content owner',deadline:'Deadline',done:'Definition of done',budget:'Budget stated',style:'Style'};
const status={ok:{label:'Confirmed',icon:'✓',className:'confirmed'},warning:{label:'Unclear',icon:'~',className:'unclear'},error:{label:'Missing',icon:'!',className:'missing'}};

export function diagnosticRow(d:Diagnostic,source:string,select:(start:number,end:number,sourceId?:string)=>void,onRead?:(id:string,read:boolean)=>void,pdfPages?:readonly PdfPageSpan[],conflicted=false):HTMLElement{
  const row=node('article',`diagnostic diagnostic-${d.status}`);row.id=`finding-${d.id}`;row.tabIndex=-1;const s=status[d.status];
  const top=node('div','diagnostic-top');const badge=node('span',`diagnostic-badge ${s.className}`,conflicted&&d.status==='ok'?'↔ Verified wording':`${s.icon} ${s.label}`);
  top.append(badge,node('span','rule-id',d.ruleId),node('h4','',d.slot?labels[d.slot]??d.slot:'Human read needed'));row.append(top);
  if(d.quote){
    const q=node('blockquote','source-quote',`“${d.quote.text}”`);
    const position=node('button','position-button',`[${d.quote.start}, ${d.quote.end}) ↗`);position.type='button';position.setAttribute('aria-label',`Select source: ${d.quote.text}, position ${d.quote.start} to ${d.quote.end}; [${d.quote.start}, ${d.quote.end}) ↗`);position.addEventListener('click',()=>{if(d.quote)select(d.quote.start,d.quote.end);});
    const matchedPages=pdfPages?findPdfPagesForSpan(d.quote,pdfPages):[];
    const pageNumber=matchedPages.length===1?matchedPages[0]:undefined;
    if(pageNumber!==undefined){
      const posRow=node('div','button-group');
      posRow.append(position,node('span','rule-id pdf-page-label',`PDF page ${pageNumber}`));
      row.append(q,posRow);
    }else{
      row.append(q,position);
    }
    const metaParts:string[]=[];
    if(d.line)metaParts.push(`Line ${d.line}`);
    if(d.canonicalValue){
      const extra=[d.constraint,d.currency==='UNKNOWN'?'currency unknown':d.currency].filter(Boolean).join(', ');
      metaParts.push(`Canonical: ${d.canonicalValue}${extra?` (${extra})`:''}`);
    }
    if(metaParts.length)row.append(node('p','brief-note',metaParts.join(' · ')));
  }else row.append(node('p','missing-description',`${d.slot?labels[d.slot]??d.slot:'Detail'} has not been stated. To be confirmed.`));
  for(const line of d.trace){const match=line.match(/at \[(\d+), (\d+)\)/);if(match){const start=Number(match[1]),end=Number(match[2]);if(start>=0&&end>start&&end<=source.length){row.append(node('blockquote','source-quote',`Related wording: “${source.slice(start,end)}” [${start}, ${end})`));}}}
  row.append(detail('Why this was flagged',d.trace));
  if(d.ruleId==='BR-000'){
    const label=node('label','read-ack');const input=node('input');input.type='checkbox';input.dataset.diagnosticId=d.id;input.checked=Boolean(d.readByYou);input.disabled=!onRead;
    input.addEventListener('change',()=>onRead?.(d.id,input.checked));
    label.append(input,node('span','',`Read by you · source [${d.quote?.start}, ${d.quote?.end})`));
    row.append(label,node('p','human-note','A human-read acknowledgement removes only this residue blocker. It never confirms a fact or settles a decision.'));
  }
  return row;
}

let lastRenderedScore:number|undefined;
function renderReadiness(r:Analysis):void{
  const host=get('#readiness');host.replaceChildren();
  const banner=node('div',`readiness-banner ${r.gate==='READY'?'ready':'blocked'}`);
  const gate=node('div','gate');gate.append(node('span','gate-icon',r.gate==='READY'?'✓':'!'),node('strong','',r.gate==='READY'?'READY FOR REVIEW':'BLOCKED'));
  const summary=node('div','readiness-summary');summary.append(node('strong','',`${r.settled} of ${r.total} required decisions have verified evidence`),node('span','',r.blockers.length?`${r.blockers.length} blockers · Resolve these before work starts.`:'No configured clarification blockers remain.'));
  const meter=node('div','readiness-meter');
  const scoreVal=r.completenessScore??Math.round((r.settled/r.total)*100);
  const scoreEl=node('strong','settled-count',`${r.settled}/${r.total}`);
  const completenessEl=node('span','completeness-score',`Completeness: ${scoreVal}/100`);completenessEl.id='completeness-score';
  if(lastRenderedScore!==undefined&&lastRenderedScore!==scoreVal&&typeof window!=='undefined'&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
    const from=lastRenderedScore,to=scoreVal,start=performance.now(),dur=280;
    const step=(now:number)=>{
      const p=Math.min(1,(now-start)/dur);
      completenessEl.textContent=`Completeness: ${Math.round(from+(to-from)*p)}/100`;
      if(p<1)requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  lastRenderedScore=scoreVal;
  meter.append(scoreEl,node('span','','decisions settled'),completenessEl);
  banner.append(gate,summary,meter);host.append(banner);
  const decisions=node('div','decision-strip');
  for(const field of r.brief.fields){const settled=field.status==='settled';decisions.append(node('span',settled?'decision settled':'decision unresolved',`${settled?'✓':'○'} ${labels[field.slot]??field.slot}`));}
  host.append(decisions,node('p','gate-note','Formula: Verified required weight / total required weight × 100. Unresolved conflicts or missing P0 decisions force BLOCKED regardless of score. Readiness is guidance, not project approval, cost estimate, feasibility certification, or sign-off.'));
  if(r.blockers.length)host.append(detail(`View ${r.blockers.length} blockers`,r.blockers.map(id=>{const d=r.diagnostics.find(d=>d.id===id);return labels[id]??(d?.quote?`Human read needed: “${d.quote.text}” [${d.quote.start}, ${d.quote.end})`:id);})));
}

export function renderReview(r:Analysis,select:(start:number,end:number,sourceId?:string)=>void,onRead?:(id:string,read:boolean)=>void,provenance?:ExtractionProvenance,onHighlightFinding?:(id:string)=>void):void{
  const host=get('#panel-review');host.replaceChildren();
  const conflictedIds=new Set(r.conflicts.flatMap(conflict=>conflict.evidence.map(item=>item.diagnosticId)));
  const heading=node('div','panel-heading');heading.append(node('h3','','What the request tells us'),node('span','panel-subtitle',`${r.diagnostics.filter(d=>d.status==='ok'&&!conflictedIds.has(d.id)).length} confirmed · ${conflictedIds.size} verified in conflict · ${r.diagnostics.filter(d=>d.status==='warning').length} unclear · ${r.diagnostics.filter(d=>d.status==='error').length} missing`));host.append(heading);
  const pdfPages=provenance?.format==='pdf'?provenance.pdf?.pages:undefined;
  for(const conflict of r.conflicts){
    const card=node('section','diagnostic conflict-card');card.tabIndex=-1;
    card.append(node('h4','',`${labels[conflict.slot]??conflict.slot} conflict`),node('p','missing-description','Verified wording points to competing values. No decision is selected; this field remains To be confirmed.'));
    for(const evidence of conflict.evidence){
      card.append(node('blockquote','source-quote',`“${evidence.quote.text}”`));
      const position=node('button','position-button',`[${evidence.quote.start}, ${evidence.quote.end}) ↗`);position.type='button';position.addEventListener('click',()=>{select(evidence.quote.start,evidence.quote.end,evidence.sourceId);onHighlightFinding?.(evidence.diagnosticId);});card.append(position);
    }
    host.append(card);
  }
  const verified=r.diagnostics.filter(d=>{
    const source=evidenceSource(r,d.sourceId);
    return source?.eligibility==='accepted'&&verifiedDiagnostics(source.text,[d]).length===1;
  });
  const filters=node('div','review-filters');filters.setAttribute('role','group');filters.setAttribute('aria-label','Filter findings');
  const count=node('p','brief-note');count.id='filter-result-count';count.setAttribute('role','status');
  const list=node('div');list.id='finding-list';
  const rows=verified.map(d=>{
    const source=evidenceSource(r,d.sourceId);
    const row=diagnosticRow(d,source?.text??r.source,(start,end)=>{
      select(start,end,d.sourceId);
      rows.forEach(item=>item.row.classList?.remove('active-finding'));
      row.classList?.add('active-finding');
      onHighlightFinding?.(d.id);
    },onRead,source?.pages??(!d.sourceId||d.sourceId==='src:request:1'?pdfPages:undefined),conflictedIds.has(d.id));
    if(source?.filename)row.prepend(node('p','brief-note',source.filename));
    return {d,row};
  });
  const options:[ReviewFilter,string][]=[['all','All'],['ok','Confirmed'],['warning','Unclear'],['error','Missing']];
  const buttons:HTMLButtonElement[]=[];
  const slotSelect=node('select');slotSelect.id='review-filter-slot';slotSelect.setAttribute('aria-label','Filter by decision slot');
  const uniqueSlots=[...new Set(verified.map(d=>d.slot??'residue'))];
  const makeOpt=(txt:string,val:string)=>{const o=node('option','',txt);o.value=val;return o;};
  slotSelect.append(makeOpt('All slots','all'));
  for(const slot of uniqueSlots)slotSelect.append(makeOpt(slot==='residue'?'Human read':(labels[slot]??slot),slot));
  const sevSelect=node('select');sevSelect.id='review-filter-severity';sevSelect.setAttribute('aria-label','Filter by severity');
  for(const [val,txt] of [['all','All severities'],['error','Blocking / Missing'],['warning','Warning / Unclear'],['ok','Confirmed / OK']] as const)sevSelect.append(makeOpt(txt,val));
  const clearBtn=node('button','secondary-button','Clear filters');clearBtn.type='button';clearBtn.id='review-filter-clear';

  const apply=(filter:ReviewFilter)=>{
    host.dataset.reviewFilter=filter;
    const slotVal=slotSelect.value||'all';
    const sevVal=sevSelect.value||'all';
    let shown=0;
    for(const {d,row} of rows){
      const matchStatus=matchesFilter(d,filter);
      const matchSlot=slotVal==='all'||(d.slot??'residue')===slotVal;
      const matchSev=sevVal==='all'||d.status===sevVal;
      row.hidden=!(matchStatus&&matchSlot&&matchSev);
      if(!row.hidden)shown++;
    }
    buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(options[i]![0]===filter)));
    count.textContent=shown?`${shown} of ${rows.length} findings shown.`:'No findings match this filter. Clear filters to see the full review.';
  };
  for(const [filter,label] of options){const button=node('button','secondary-button',`${label} (${verified.filter(d=>matchesFilter(d,filter)).length})`);button.id=`review-filter-${filter}`;button.type='button';button.setAttribute('aria-controls','finding-list');button.addEventListener('click',()=>apply(filter));buttons.push(button);filters.append(button);}
  slotSelect.addEventListener('change',()=>apply((host.dataset.reviewFilter as ReviewFilter)||'all'));
  sevSelect.addEventListener('change',()=>apply((host.dataset.reviewFilter as ReviewFilter)||'all'));
  clearBtn.addEventListener('click',()=>{slotSelect.value='all';sevSelect.value='all';apply('all');});
  filters.append(slotSelect,sevSelect,clearBtn);
  list.append(...rows.map(item=>item.row));host.append(filters,count,list);
  const prior=host.dataset.reviewFilter;apply(options.some(([key])=>key===prior)?prior as ReviewFilter:'all');
}

async function copy(textarea:HTMLTextAreaElement,feedback:HTMLElement,text=textarea.value):Promise<void>{
  try{await navigator.clipboard.writeText(text);feedback.textContent='Copied to clipboard.';}
  catch{textarea.value=text;textarea.focus();textarea.select();feedback.textContent='Copy permission unavailable. Text selected; press Ctrl+C or Command+C.';}
}
function downloadFile(filename:string,mimeType:string,content:string,feedback:HTMLElement,successMessage:string):void{
  try{
    const blob=new Blob([content],{type:mimeType});
    const url=URL.createObjectURL(blob);
    const anchor=node('a');anchor.href=url;anchor.download=filename;anchor.hidden=true;
    document.body.append(anchor);anchor.click();anchor.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    feedback.textContent=successMessage;
  }catch{
    feedback.textContent=`Could not export ${filename}.`;
  }
}
function downloadJson(r:Analysis,feedback:HTMLElement,provenance?:ExtractionProvenance,decisionHistory:readonly DecisionRecord[]=[]):void{
  try{
    const json=formatAnalysisJson(r,provenance,decisionHistory);
    downloadFile('briefready-analysis.json','application/json',json,feedback,'Downloaded briefready-analysis.json (verified analysis only).');
  }catch{
    feedback.textContent='Could not export analysis JSON.';
  }
}
function renderBrief(
  r:Analysis,
  select:(start:number,end:number,sourceId?:string)=>void,
  preserve:boolean,
  provenance?:ExtractionProvenance,
  decisionHistory:readonly DecisionRecord[]=[],
  revisions:readonly SessionRevision[]=[],
):void{
 const host=get('#panel-brief');host.replaceChildren();
 renderStructuredBrief(
  host,
  r,
  select,
  preserve,
  provenance,
  (content,fallback,feedback)=>{void copy(fallback,feedback,content);},
  (filename,mimeType,content,feedback,message)=>downloadFile(filename,mimeType,content,feedback,message),
  feedback=>downloadJson(r,feedback,provenance,decisionHistory),
  decisionHistory,
  revisions,
 );
}
function renderQuestions(r:Analysis):void{
  const host=get('#panel-questions');host.replaceChildren();
  const heading=node('div','panel-heading');heading.append(node('h3','','Ask the important things first'),node('span','panel-subtitle','Top 5 by priority'));host.append(heading);
  const formula=detail('Visible ranking formula: Priority = 10×S + 3×T + 2×D',['S = severity: Missing/error 2; Unclear/warning 1.','T = slot weight, 1–3, declared in the rule pack.','D = number of emitted diagnostics dependent on this decision.','Ties go to the lower rule ID. Style is advisory and never blocks READY.']);formula.open=true;host.append(formula);
  const list=node('ol','question-list');
  r.questions.forEach((q,i)=>{
    const item=node('li','question');if(i>=5)item.hidden=true;
    const head=node('div','question-heading');head.append(node('span','question-number',String(i+1).padStart(2,'0')),node('h4','',q.text),node('span','priority',String(q.priority)));
    item.append(head,node('p','question-formula',`${q.ruleId} · ${10}×${q.severity} + 3×${q.weight} + 2×${q.dependents} = ${q.priority}${q.slot==='style'?' · Advisory, non-blocking':''}`));list.append(item);
  });host.append(list);
  if(r.questions.length>5){const show=node('button','secondary-button',`Show all ${r.questions.length} questions`);show.type='button';show.setAttribute('aria-expanded','false');show.addEventListener('click',()=>{const expanded=show.getAttribute('aria-expanded')==='true';Array.from(list.children).forEach((child,i)=>{(child as HTMLElement).hidden=!expanded?false:i>=5;});show.setAttribute('aria-expanded',String(!expanded));show.textContent=expanded?`Show all ${r.questions.length} questions`:'Show top 5 only';});host.append(show);}
  if(r.questions.length){const area=node('div','question-export');const label=node('label','field-label','TOP FIVE · COPYABLE QUESTIONS');label.htmlFor='question-copy-text';const text=node('textarea');text.id='question-copy-text';text.readOnly=true;text.value=formatQuestions(r,'chat');text.rows=7;const feedback=node('p','copy-feedback');feedback.setAttribute('role','status');const actions=node('div','question-copy-actions');for(const [format,title] of [['chat','Copy as chat'],['markdown','Copy Markdown'],['text','Copy plain text']] as const){const button=node('button','secondary-button',title);button.type='button';button.id=`copy-questions-${format}`;button.addEventListener('click',()=>{text.value=formatQuestions(r,format);void copy(text,feedback);});actions.append(button);}area.append(label,text,actions,feedback);host.append(area);}
  if(!r.questions.length)host.append(node('p','brief-note','No unanswered configured decision questions. Check any human-read blockers separately.'));
}
export function renderScopeChangesPanel(
  history:readonly SessionRevision[],
  transitionIndex:number,
  onSelectTransition:(index:number)=>void,
  select:(start:number,end:number,sourceId?:string)=>void,
  decisionHistory:readonly DecisionRecord[]=[],
):void{
  const changes=document.querySelector<HTMLElement>('#panel-changes');
  if(changes)renderScopeChanges(changes,history,transitionIndex,onSelectTransition,select,decisionHistory);
}
export function renderResults(
  r:Analysis,
  select:(start:number,end:number,sourceId?:string)=>void,
  onRead?:(id:string,read:boolean)=>void,
  preserveDraft=false,
  provenance?:ExtractionProvenance,
  history:readonly SessionRevision[]=[],
  transitionIndex=0,
  onSelectTransition:(index:number)=>void=()=>{},
  decisionHistory:readonly DecisionRecord[]=[],
  onDecision?:(conflictId:string,selectedDiagnosticId?:string,rationale?:string)=>void,
  onHighlightFinding?:(id:string)=>void,
):void{
  get('#results').hidden=false;get('#stale-note').hidden=true;
  get('#review-count').textContent=String(r.diagnostics.length);get('#question-count').textContent=String(r.questions.length);
  renderReadiness(r);renderReview(r,select,onRead,provenance,onHighlightFinding);renderBrief(r,select,preserveDraft,provenance,decisionHistory,history);renderQuestions(r);
  const ledger=document.querySelector<HTMLElement>('#panel-ledger');if(ledger)renderLedger(ledger,r,select,provenance,decisionHistory,onDecision);
  const changes=document.querySelector<HTMLElement>('#panel-changes');if(changes)renderScopeChanges(changes,history,transitionIndex,onSelectTransition,select,decisionHistory);
  const latestReply=[...history].reverse().find(rev=>rev.kind==='reply'&&rev.patch);
  const latestIdx=latestReply?history.indexOf(latestReply):-1;
  const mapping=document.querySelector<HTMLElement>('#reply-mapping');if(mapping)renderReplyMapping(mapping,latestIdx>0?history[latestIdx-1]?.analysis:undefined,latestReply?.patch,select);
  const ignored=get('#ignored');ignored.replaceChildren();
  const details=detail(`Ignored · ${r.ignored.length} spans`,r.ignored.length?r.ignored.map(s=>`“${s.text}” [${s.start}, ${s.end}) — greeting or politeness`):['No greetings or politeness spans were ignored. Grammatical filler tokens are excluded from residue, not treated as client evidence.']);ignored.append(details);
}

export function renderPatchSummary(p:PatchOutput):void{
  const host=get('#patch-summary');host.replaceChildren();host.hidden=false;
  const before=p.beforeSettled,after=p.afterSettled;
  const top=node('div','patch-summary-top');
  const title=node('div');title.append(node('span','eyebrow','REPLY APPLIED'),node('h3','',`${before} → ${after} of ${p.total} settled`));
  top.append(title,node('span','delta-badge',p.gate==='READY'?'READY FOR REVIEW':'BLOCKED'));host.append(top);
  host.append(node('p','',`${p.beforeSettled} → ${p.afterSettled} of ${p.total} decisions settled. Original source preserved; combined source: ${p.source.length.toLocaleString('en-US')} characters.`));
  const fields=node('div','patch-fields');
  for(const change of p.fieldChanges){const row=node('div','patch-field');row.append(node('strong','',labels[change.slot]??change.slot),node('span','',`${change.before.value} → ${change.after.value}`));fields.append(row);}
  if(!p.fieldChanges.length)fields.append(node('p','','No decision field changed. Review any new human-read blockers.'));
  host.append(fields,detail(`Every diagnostic change · ${p.added.length} added, ${p.removed.length} removed, ${p.changed.length} updated`,p.explanations.map(e=>`${e.diagnosticId}: ${e.reason}`)));
  host.append(node('p','patch-footnote','Questions and checklist are rebuilt from the updated evidence; priorities are recalculated using the same pack weights and dependency formula. Readiness is orientation only.'));
}
