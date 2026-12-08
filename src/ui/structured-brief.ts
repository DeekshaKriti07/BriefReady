import type {Analysis,DecisionRecord,ExtractionProvenance} from '../contract/schemas';
import {tryAssertEvidence} from '../engine/evidence-guard';
import type {SessionRevision} from '../history/session-history';
import {get,node} from './dom';
import {formatReviewedMarkdown,formatReviewedText,type ReviewedDraftSnapshot} from './exports';
import {draftFields,draftFieldText,slotLabels,verifiedFieldEvidence,type DraftField} from './workspace-model';
interface ChecklistItem {value:string;original:string;ids:string[];edited:boolean;checked:boolean}
interface Draft {fields:DraftField[];items:ChecklistItem[];generatedItems:Set<string>;freeform?:string}
let cached:Draft|undefined;
export function clearStructuredDraft():void{cached=undefined;}
export function sourceChip(analysis:Analysis,id:string,select:(start:number,end:number)=>void,provenance?:ExtractionProvenance,manual=false):HTMLButtonElement|undefined{
 const d=analysis.diagnostics.find(d=>d.id===id);
 if(!d?.quote)return;
 const verified=tryAssertEvidence({id:'src:active',text:analysis.source,eligibility:'accepted',...(provenance?.format==='pdf'&&provenance.pdf?{pages:provenance.pdf.pages}:{})},{sourceId:'src:active',quote:d.quote});
 if(!verified)return;
 const q=verified.quote,pages=verified.pages??[];
 const title=`${manual?'Original source':'Source'} [${q.start}, ${q.end}) · line ${verified.line}${pages.length?' · PDF p. '+pages.join(', '):''}`;
 const chip=node('button','provenance-chip',`${title}: ${q.text}`);chip.type='button';chip.setAttribute('aria-label',`${title}: ${q.text}${manual?'; does not verify your edits':''}`);chip.addEventListener('click',()=>select(q.start,q.end));return chip;
}
export function renderStructuredBrief(
 host:HTMLElement,
 analysis:Analysis,
 select:(start:number,end:number)=>void,
 preserve:boolean,
 provenance:ExtractionProvenance|undefined,
 onCopy:(content:string,fallback:HTMLTextAreaElement,feedback:HTMLElement)=>void,
 onDownload:(filename:string,mimeType:string,content:string,feedback:HTMLElement,message:string)=>void,
 onJson:(feedback:HTMLElement)=>void,
 decisionHistory:readonly DecisionRecord[]=[],
 revisions:readonly SessionRevision[]=[],
):void{
 const previous = preserve ? cached : undefined;
 const fieldsFromSource = draftFields(analysis).map(field => {
  const edit = previous?.fields.find(candidate => candidate.slot === field.slot && candidate.edited);
  return edit ? {...field, value:edit.value, edited:true} : field;
 });
 const generatedItems = new Set(analysis.brief.checklist.map(item => item.text));
 const checklistFromSource = analysis.brief.checklist.flatMap(item => {
  const prior = previous?.items.find(candidate => candidate.original === item.text);
  if (prior) return [{...prior, ids:[...item.evidenceIds]}];
  if (previous?.generatedItems.has(item.text)) return [];
  return [{value:item.text, original:item.text, ids:[...item.evidenceIds], edited:false, checked:false}];
 });
 const manualItems = previous?.items.filter(item => item.edited && !generatedItems.has(item.original)) ?? [];
 cached = {
  fields:fieldsFromSource,
  items:[...checklistFromSource, ...manualItems.map(item => ({...item, ids:[]}))],
  generatedItems,
  ...(previous?.freeform === undefined ? {} : {freeform:previous.freeform}),
 };
 const draft=cached,controls:(HTMLInputElement|HTMLTextAreaElement|HTMLButtonElement)[]=[];
 const heading=node('div','panel-heading');heading.append(node('h3','','Your source-bound draft'));host.append(heading,node('p','brief-note','Unresolved fields are not facts. Edits and checklist ticks are yours: they never settle engine decisions or change readiness. Source chips verify the original wording only.'));
 const fields=node('div','brief-field-grid');
 const raw=node('textarea','brief-text');raw.id='brief-text';raw.rows=12;raw.maxLength=100000;
 const editTag=node('p','manual-edit-note');editTag.id='brief-edit-status';editTag.setAttribute('role','status');
 const feedback=node('p','copy-feedback');feedback.setAttribute('role','status');
 const compose=()=>['PROJECT BRIEF',...draft.fields.map(draftFieldText),'','DELIVERABLES CHECKLIST',...draft.items.map(item=>`[${item.checked?'x':' '}] ${item.value||'To be confirmed'}${item.edited?' [Filled by you]':''}`),'','Manual additions are not verified requirements.'].join('\n');
 const update=()=>{raw.value=draft.freeform??compose();raw.dataset.edited=String(Boolean(draft.freeform!==undefined||draft.fields.some(f=>f.edited)||draft.items.some(i=>i.edited||i.checked)));editTag.textContent=draft.freeform!==undefined?'Filled by you · Free-form mode. Structured fields are locked to protect these edits.':raw.dataset.edited==='true'?'Filled by you · Manual draft edits do not change evidence or readiness.':'Generated from verified quotes; unresolved fields remain To be confirmed.';for(const c of controls)c.disabled=draft.freeform!==undefined;};
 for(const field of draft.fields){
  const card=node('section','brief-field');card.dataset.slot=field.slot;
  const label=node('label','field-label',slotLabels[field.slot]??field.slot);label.htmlFor=`brief-field-${field.slot}`;
  const state=node('p',field.edited?'manual-edit-note':field.value?'field-source-state':'unresolved-value',field.edited?'Filled by you · not verified evidence':field.value?'Source-backed original':'To be confirmed · no settled evidence');
  const input=node('textarea');input.id=label.htmlFor;input.rows=2;input.maxLength=5000;input.value=field.value;input.placeholder='To be confirmed';input.setAttribute('aria-describedby',`field-status-${field.slot}`);
  state.id=`field-status-${field.slot}`;controls.push(input);
  input.addEventListener('input',()=>{field.value=input.value;field.edited=true;state.className='manual-edit-note';state.textContent='Filled by you · not verified evidence';update();});
  const evidence=node('div','provenance-list');
  for(const d of verifiedFieldEvidence(analysis,field.slot,field.evidenceIds)){const chip=sourceChip(analysis,d.id,select,provenance,true);if(chip)evidence.append(chip);}
  if(!evidence.children.length)evidence.append(node('span','unresolved-value','No verified source for this field.'));
  const print=node('p','print-draft-value',field.value||'To be confirmed');input.addEventListener('input',()=>{print.textContent=field.value||'To be confirmed';});
  card.append(label,state,input,print,evidence);fields.append(card);
 }
 host.append(fields);
 const checklist=node('section','draft-checklist');checklist.append(node('h3','','Your editable checklist'),node('p','brief-note','Check marks record your review, not client approval. At most 20 items.'));
 const list=node('div');
 const drawItems=()=>{list.replaceChildren();draft.items.forEach((item,index)=>{
  const row=node('div','checklist-item');const check=node('input');check.type='checkbox';check.checked=item.checked;check.setAttribute('aria-label',`Reviewed by you: checklist item ${index+1}`);check.addEventListener('change',()=>{item.checked=check.checked;update();});
  const label=node('label','field-label',`Item ${index+1}`);const input=node('input');input.type='text';input.id=`checklist-item-${index}`;label.htmlFor=input.id;input.value=item.value;input.maxLength=2000;
  const tag=node('p',item.edited?'manual-edit-note':'brief-note',item.edited?'Filled by you · not verified evidence':'Source-backed checklist text');
  input.addEventListener('input',()=>{item.value=input.value;item.edited=true;tag.className='manual-edit-note';tag.textContent='Filled by you · not verified evidence';update();});
  const remove=node('button','secondary-button','Remove');remove.type='button';remove.setAttribute('aria-label',`Remove checklist item ${index+1}`);remove.addEventListener('click',()=>{draft.items.splice(index,1);drawItems();update();get<HTMLButtonElement>('#add-checklist-item').focus();});
  row.append(check,label,input,tag);for(const id of item.ids){const chip=sourceChip(analysis,id,select,provenance,true);if(chip)row.append(chip);}row.append(remove);list.append(row);controls.push(check,input,remove);
 });};drawItems();
 const add=node('button','secondary-button','Add your own checklist item');add.id='add-checklist-item';add.type='button';add.addEventListener('click',()=>{if(draft.items.length>=20){feedback.textContent='Checklist limit reached (20 items).';return;}draft.items.push({value:'',original:'',ids:[],edited:true,checked:false});drawItems();update();get<HTMLInputElement>(`#checklist-item-${draft.items.length-1}`).focus();});controls.push(add);checklist.append(list,add);host.append(checklist);
 const advanced=node('details','trace');advanced.append(node('summary','','Copy or edit a free-form draft'));
 const label=node('label','brief-label','DRAFT TEXT · includes your manual edits');label.htmlFor=raw.id;
 raw.addEventListener('input',()=>{draft.freeform=raw.value;update();});
 const reset=node('button','secondary-button','Replace free-form edits with structured draft');reset.type='button';reset.addEventListener('click',()=>{draft.freeform=undefined;update();fields.querySelector<HTMLTextAreaElement>('textarea')?.focus();});
 const snapshot=():ReviewedDraftSnapshot=>({
  fields:draft.fields.map(f=>({slot:f.slot,value:f.value,edited:f.edited})),
  items:draft.items.map(i=>({value:i.value,edited:i.edited,checked:i.checked})),
  ...(draft.freeform!==undefined?{freeform:draft.freeform}:{}),
 });
 const actions=node('div','question-copy-actions');
 const copyMd=node('button','','Copy Markdown');copyMd.id='copy-markdown';copyMd.type='button';copyMd.addEventListener('click',()=>onCopy(formatReviewedMarkdown(analysis,snapshot(),decisionHistory,revisions),raw,feedback));
 const dlMd=node('button','secondary-button','Download .md');dlMd.id='download-markdown';dlMd.type='button';dlMd.addEventListener('click',()=>onDownload('briefready-brief.md','text/markdown;charset=utf-8',formatReviewedMarkdown(analysis,snapshot(),decisionHistory,revisions),feedback,'Downloaded briefready-brief.md.'));
 const copyTxt=node('button','secondary-button','Copy plain text');copyTxt.id='copy-text';copyTxt.type='button';copyTxt.addEventListener('click',()=>onCopy(formatReviewedText(analysis,snapshot(),decisionHistory,revisions),raw,feedback));
 const dlTxt=node('button','secondary-button','Download .txt');dlTxt.id='download-text';dlTxt.type='button';dlTxt.addEventListener('click',()=>onDownload('briefready-brief.txt','text/plain;charset=utf-8',formatReviewedText(analysis,snapshot(),decisionHistory,revisions),feedback,'Downloaded briefready-brief.txt.'));
 const json=node('button','secondary-button','Download verified JSON');json.id='download-json';json.type='button';json.addEventListener('click',()=>onJson(feedback));
 const print=node('button','secondary-button','Print');print.id='print-brief';print.type='button';print.addEventListener('click',()=>window.print());
 actions.append(copyMd,dlMd,copyTxt,dlTxt,json,print);
 advanced.append(label,raw,reset);host.append(editTag,actions,feedback,advanced,node('p','brief-note','Verified JSON exports engine evidence and conflict decision history, not manual draft edits. Markdown and plain-text exports include your labelled edits. Download manual edits before reloading.'));update();
}
