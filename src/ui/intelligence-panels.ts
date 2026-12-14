import type {Analysis,DecisionRecord,ExtractionProvenance,PatchOutput} from '../contract/schemas';
import {activeDecisionForConflict} from '../decisions/review';
import {getAdjacentTransition,type SessionRevision} from '../history/session-history';
import {detail,node} from './dom';
import {conflictFeed,replyFeed,slotLabels,verifiedFieldEvidence} from './workspace-model';
import {sourceChip} from './structured-brief';
export function renderLedger(
 host:HTMLElement,
 analysis:Analysis,
 select:(start:number,end:number,sourceId?:string)=>void,
 provenance?:ExtractionProvenance,
 decisionHistory:readonly DecisionRecord[]=[],
 onDecision?:(conflictId:string,selectedDiagnosticId?:string,rationale?:string)=>void,
):void{
 host.replaceChildren(node('h3','','Conflict & Decision Ledger'),node('p','brief-note','Nothing is selected automatically. Both competing quotes remain visible even after you record a reviewed choice.'));
 const feed=conflictFeed(analysis);const notice=node('p',feed.state==='available'?'brief-note':'integration-notice');notice.id='ledger-status';
 const unresolvedCount=feed.conflicts.filter(c=>!activeDecisionForConflict(analysis,decisionHistory,c.id)).length;
 notice.textContent=feed.state==='unavailable'?'Conflict feed unavailable in the current engine.':feed.state==='invalid'?'Conflict data failed validation. Do not rely on these decisions; clarify the source.':feed.conflicts.length?`${feed.conflicts.length} conflict(s) detected · ${unresolvedCount} unresolved.`:'The engine reports no conflicts in this analysis; still review every decision.';
 host.append(notice);
 for(const conflict of feed.conflicts){
  const active=activeDecisionForConflict(analysis,decisionHistory,conflict.id);
  const group=node('section','ledger-conflict');group.dataset.conflictId=conflict.id;
  group.append(node('h4','',`${slotLabels[conflict.slot]??conflict.slot} · ${active?`Reviewed choice: “${active.quote?.text}”`:'Unresolved'}`));
  const claims=node('div','claim-grid');
  const radios:HTMLInputElement[]=[];
  for(const [idx,claim] of conflict.evidence.entries()){
   const card=node('article','claim-card');
   const radioLabel=node('label','check-label');
   const radio=node('input');radio.type='radio';radio.name=`decision-${conflict.id}`;radio.value=claim.diagnosticId;radio.id=`choice-${conflict.id}-${idx}`;
   radios.push(radio);
   radioLabel.append(radio,node('span','','Select this claim'));
   const originLabel=claim.sourceId?`${claim.sourceId}${claim.sourceRole?` (${claim.sourceRole}${claim.filename?`: ${claim.filename}`:''})`:''}`:undefined;
   card.append(radioLabel,node('p',active?.selectedDiagnosticId===claim.diagnosticId?'':'unresolved-value',active?.selectedDiagnosticId===claim.diagnosticId?'Currently selected reviewed choice':'Competing claim · not automatically selected'),...(originLabel?[node('p','brief-note',`Source: ${originLabel}`)]:[]),node('blockquote','source-quote',`“${claim.quote.text}”`));
   const chip=sourceChip(analysis,claim.diagnosticId,select,provenance);if(chip)card.append(chip);
   claims.append(card);
  }
  group.append(claims);
  const ratLabel=node('label','field-label','Optional rationale');const ratInput=node('input');ratInput.type='text';ratInput.id=`rationale-${conflict.id}`;ratLabel.htmlFor=ratInput.id;ratInput.placeholder='Why this claim applies (optional)…';ratInput.maxLength=500;
  group.append(ratLabel,ratInput);
  const actions=node('div','button-group');
  const recordBtn=node('button','secondary-button','Record reviewed choice');recordBtn.type='button';recordBtn.id=`record-decision-${conflict.id}`;recordBtn.disabled=true;
  for(const radio of radios){radio.addEventListener('change',()=>{recordBtn.disabled=!radios.some(r=>r.checked);});}
  recordBtn.addEventListener('click',()=>{const selected=radios.find(r=>r.checked)?.value;if(selected)onDecision?.(conflict.id,selected,ratInput.value);});
  actions.append(recordBtn);
  if(active){
   const clearBtn=node('button','secondary-button','Clear choice');clearBtn.type='button';clearBtn.id=`clear-decision-${conflict.id}`;
   clearBtn.addEventListener('click',()=>onDecision?.(conflict.id,undefined,ratInput.value));
   actions.append(clearBtn);
  }
  group.append(actions);
  const conflictHistory=decisionHistory.filter(d=>d.conflictId===conflict.id);
  if(conflictHistory.length){
   group.append(detail(`Decision history (${conflictHistory.length})`,conflictHistory.map(d=>{
    const meta=[d.sourceId??'src:request:1',d.decidedBy??'user',d.timestamp??''].filter(Boolean).join(' · ');
    const rat=d.rationale?` · rationale: ${d.rationale}`:'';
    return d.status==='selected'?`rev ${d.revision}: Selected “${d.quote?.text}” [${d.quote?.start}, ${d.quote?.end}) (${meta}${rat})`:`rev ${d.revision}: Cleared choice (${meta}${rat})`;
   })));
  }
  host.append(group);
 }
 const decisions=node('div','decision-ledger');for(const field of analysis.brief.fields){const row=node('section','ledger-decision');row.append(node('h4','',slotLabels[field.slot]??field.slot),node('p',field.status==='settled'?'':'unresolved-value',field.status==='settled'?field.value:'To be confirmed'),node('p','brief-note',field.status==='settled'?'Settled from verified evidence; inspect its source.':'Unresolved · not a confirmed requirement.'));for(const d of verifiedFieldEvidence(analysis,field.slot,field.evidenceIds)){const chip=sourceChip(analysis,d.id,select,provenance);if(chip)row.append(chip);}decisions.append(row);}host.append(decisions);
}
export function renderReplyMapping(host:HTMLElement,before:Analysis|undefined,patch:PatchOutput|undefined,select:(start:number,end:number,sourceId?:string)=>void):void{
 host.replaceChildren(node('h3','','Reply-to-question mapping'));
 if(!before||!patch){host.append(node('p','brief-note','Apply a reviewed client reply to inspect its question mapping. A suggestion is not confirmation.'));return;}
 const feed=replyFeed(patch,before);
 if(feed.state!=='available'||!feed.mapping){host.append(node('p','integration-notice',feed.state==='unavailable'?'Mapping feed unavailable in the current engine. No answer-to-question relationship is inferred by this screen.':'Mapping data is inconsistent or failed validation. Needs review; no mapping is endorsed.'));return;}
 const mapping=feed.mapping;
 host.append(node('p',mapping.status==='mapped'?'brief-note':'unresolved-value',mapping.status==='mapped'?'Mapped by the engine · review the wording and destination question.':mapping.status==='ambiguous'?'Ambiguous · do not treat these as uniquely answered questions.':'Unmapped · no question was assigned by the engine.'));
 const groups=mapping.status==='mapped'?mapping.mappings.map(m=>({slot:m.slot,ids:m.diagnosticIds})): [{slot:mapping.status==='ambiguous'?mapping.candidateSlots.join(', '):'No question',ids:mapping.diagnosticIds}];
 for(const group of groups){const row=node('section','mapping-card');const q=before.questions.find(q=>q.slot===group.slot);row.append(node('h4','',q?.text??slotLabels[group.slot]??group.slot));for(const id of group.ids){const d=patch.analysis.diagnostics.find(d=>d.id===id);if(!d?.quote)continue;row.append(node('blockquote','source-quote',`“${d.quote.text}”`));const chip=sourceChip(patch.analysis,id,select);if(chip)row.append(chip);}host.append(row);}
 if(mapping.status==='ambiguous'){
  const chooser=node('section','mapping-card');chooser.id='mapping-needs-choice';
  chooser.append(node('h4','','Choose which question this reply addresses'));
  const sel=node('select');sel.id='mapping-choice-slot';sel.setAttribute('aria-label','Select target question');
  const makeOpt=(txt:string,val:string)=>{const o=node('option','',txt);o.value=val;return o;};
  sel.append(makeOpt('Keep unresolved (needs clarification)',''));
  for(const slot of mapping.candidateSlots)sel.append(makeOpt(slotLabels[slot]??slot,slot));
  const confirmBtn=node('button','secondary-button','Confirm mapping choice');confirmBtn.type='button';confirmBtn.id='confirm-mapping-choice';
  const msg=node('p','brief-note','');
  confirmBtn.addEventListener('click',()=>{msg.textContent=sel.value?`Noted for ${slotLabels[sel.value]??sel.value}. Explicit confirmed wording is still required to settle the brief field.`:'Kept unresolved until the client clarifies.';});
  chooser.append(sel,confirmBtn,msg);host.append(chooser);
 }
}
export function renderScopeChanges(
 host:HTMLElement,
 history:readonly SessionRevision[],
 transitionIndex:number,
 onSelectTransition:(index:number)=>void,
 select:(start:number,end:number,sourceId?:string)=>void,
 decisionHistory:readonly DecisionRecord[]=[],
):void{
 host.replaceChildren(node('h3','','Reply & Scope changes'));
 const transition=getAdjacentTransition(history,transitionIndex);
 if(!transition){host.append(node('p','brief-note','No client reply or reviewed decision has been recorded for this analysis. The original stays intact; applying a reply or recording a conflict choice creates a new local revision.'));return;}
 const {index,before:beforeRev,after:afterRev,totalTransitions}=transition;
 const before=beforeRev.analysis,after=afterRev.analysis,patch=afterRev.patch;
 const kindLabel=afterRev.kind==='reply'?'Client reply':'Reviewed conflict decision';
 const nav=node('div','button-group');
 const prevBtn=node('button','secondary-button','← Previous revision');prevBtn.id='scope-prev';prevBtn.type='button';prevBtn.disabled=index===0;prevBtn.addEventListener('click',()=>onSelectTransition(index-1));
 const nextBtn=node('button','secondary-button','Next revision →');nextBtn.id='scope-next';nextBtn.type='button';nextBtn.disabled=index>=totalTransitions-1;nextBtn.addEventListener('click',()=>onSelectTransition(index+1));
 const navCounter=node('span','panel-subtitle',`Revision ${index+1} of ${totalTransitions}`);navCounter.id='scope-revision-counter';
 nav.append(prevBtn,nextBtn,navCounter);
 host.append(nav);
 host.append(node('p','',`v${beforeRev.version} → v${afterRev.version} (${kindLabel}): ${before.settled}/${before.total} → ${after.settled}/${after.total} settled · ${after.gate}`),node('p','brief-note','These are in-memory session revisions, not saved history. A reply is appended, never substituted for the original. Manual draft edits are not promoted to evidence.'));
 const sources=node('div','claim-grid');
 for(const [idAttr,label,text] of [['scope-before',`v${beforeRev.version} · ${beforeRev.version===1?'original request':'previous revision'}`,before.source],['scope-after',`v${afterRev.version} · ${afterRev.kind==='reply'?'request plus reply':'after conflict decision'}`,after.source]] as const){
  const card=node('section','claim-card');const title=node('label','field-label',label);const input=node('textarea');input.id=idAttr;title.htmlFor=input.id;input.value=text;input.readOnly=true;input.rows=7;card.append(title,input);sources.append(card);
 }
 host.append(sources);
 if(afterRev.kind==='decision'&&afterRev.decisionRecordId){
  const rec=decisionHistory.find(d=>d.id===afterRev.decisionRecordId);
  if(rec){
   const decCard=node('section','scope-field');
   decCard.append(node('h4','',`Conflict decision · ${slotLabels[rec.slot]??rec.slot}`),node('p','brief-note',rec.status==='selected'&&rec.quote?`Reviewed choice recorded: “${rec.quote.text}” [${rec.quote.start}, ${rec.quote.end}) (rev ${rec.revision})`:`Reviewed choice cleared (rev ${rec.revision}); field remains To be confirmed.`));
   if(rec.status==='selected'&&rec.selectedDiagnosticId){const chip=sourceChip(after,rec.selectedDiagnosticId,select);if(chip)decCard.append(chip);}
   host.append(decCard);
  }
 }
 const fields=node('div','scope-field-list');
 if(patch){
  for(const change of patch.fieldChanges){const row=node('section','scope-field');row.append(node('h4','',slotLabels[change.slot]??change.slot));const pair=node('div','claim-grid');for(const [name,field] of [['Before',change.before],['After',change.after]] as const){const col=node('div','claim-card');col.append(node('strong','',name),node('p',field.status==='unresolved'?'unresolved-value':'',field.value));pair.append(col);}row.append(pair,node('p','brief-note',change.reason));for(const id of change.after.evidenceIds){const chip=sourceChip(after,id,select);if(chip)row.append(chip);}fields.append(row);}
  if(!patch.fieldChanges.length)fields.append(node('p','brief-note','No decision field changed. Inspect any new human-read blockers.'));
 }else{
  let changedCount=0;
  for(const afterField of after.brief.fields){
   const beforeField=before.brief.fields.find(f=>f.slot===afterField.slot);
   if(!beforeField||beforeField.status===afterField.status&&beforeField.value===afterField.value)continue;
   changedCount++;
   const row=node('section','scope-field');row.append(node('h4','',slotLabels[afterField.slot]??afterField.slot));const pair=node('div','claim-grid');for(const [name,field] of [['Before',beforeField],['After',afterField]] as const){const col=node('div','claim-card');col.append(node('strong','',name),node('p',field.status==='unresolved'?'unresolved-value':'',field.value));pair.append(col);}row.append(pair);for(const id of afterField.evidenceIds){const chip=sourceChip(after,id,select);if(chip)row.append(chip);}fields.append(row);
  }
  if(!changedCount)fields.append(node('p','brief-note','No decision field changed in this revision.'));
 }
 host.append(fields);
 if(patch){
  for(const [label,ids] of [['Added',patch.added],['Removed',patch.removed],['Updated',patch.changed]] as const){
   const section=node('details','trace');section.append(node('summary','',`${label} findings (${ids.length})`));
   for(const id of ids){const snapshots=label==='Updated'?[['Before',before],['After',after]] as const: [[label,label==='Removed'?before:after]] as const;
    for(const [name,snapshot] of snapshots){const d=snapshot.diagnostics.find(d=>d.id===id);if(!d)continue;const row=node('article','claim-card');row.append(node('strong','',`${name} · ${slotLabels[d.slot??'']??'Human read'} · ${d.status==='ok'?'Confirmed':d.status==='warning'?'Unclear':'Missing'}`));if(d.quote){row.append(node('blockquote','source-quote',`“${d.quote.text}” [${d.quote.start}, ${d.quote.end})`));if(snapshot===after){const chip=sourceChip(snapshot,id,select);if(chip)row.append(chip);}}else row.append(node('p','unresolved-value','To be confirmed · no source quote'));row.append(detail('Reason',d.trace));section.append(row);}
   }if(!ids.length)section.append(node('p','','None'));host.append(section);
  }
 }
 const blockerText=(snapshot:Analysis,id:string)=>{const d=snapshot.diagnostics.find(d=>d.id===id);return slotLabels[id]??(d?.quote?`Human read: “${d.quote.text}” [${d.quote.start}, ${d.quote.end})`:id);};
 host.append(detail(`Before blockers (${before.blockers.length})`,before.blockers.length?before.blockers.map(id=>blockerText(before,id)):['None']),detail(`Remaining blockers (${after.blockers.length})`,after.blockers.length?after.blockers.map(id=>blockerText(after,id)):['No configured blockers. This is not project approval.']));
 const mapping=node('section');mapping.id='scope-reply-mapping';renderReplyMapping(mapping,patch?before:undefined,patch,select);host.append(mapping);
}
