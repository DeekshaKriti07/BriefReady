import type {ExtractionResult,SourceEligibility} from '../contract/schemas';
import {get,node} from './dom';
export const MAX_INBOX_FILES=5;
export interface InboxEntry {id:string;filename:string;size:number;file?:File;extraction?:ExtractionResult;text:string;reviewed:boolean;eligibility?:SourceEligibility;used:boolean;error?:string;url?:string}
export function sanitizeFilename(name:string):string{
 return name.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim()||'unnamed-file';
}
export function mayUseEvidence(entry:InboxEntry):boolean{
 const elig=entry.eligibility??(entry.reviewed?'accepted':'pending_review');
 return Boolean(entry.extraction&&!entry.error&&entry.reviewed&&elig==='accepted'&&entry.text.trim()&&entry.text.length<=50000);
}
type ManagedEntry = InboxEntry & {sourceKey:string};
export function createEvidenceInbox(onUse:(entry:ManagedEntry,attach?:boolean)=>boolean,onWithdraw:(id:string)=>void){
 const host=get('#evidence-inbox'),list=get('#inbox-list'),status=get('#inbox-status');const entries:ManagedEntry[]=[];let nextId=0;
 const announce=(text:string)=>{status.textContent=text;};
 const release=(entry:InboxEntry)=>{if(entry.url)URL.revokeObjectURL(entry.url);};
 const remove=(entry:ManagedEntry)=>{release(entry);onWithdraw(entry.sourceKey);entries.splice(entries.indexOf(entry),1);draw();get<HTMLButtonElement>('#load-file').focus();announce('Evidence item removed. Text already used in the request is not erased.');};
 function draw():void{
  list.replaceChildren();if(!entries.length)list.append(node('p','brief-note','Your inbox is empty. Import a supported file, review the extracted text, then explicitly use it. Nothing is sent to a cloud service by this UI.'));
  for(const entry of entries){
   const safeName=sanitizeFilename(entry.filename);
   const card=node('article','inbox-item');card.dataset.inboxId=entry.id;card.append(node('h3','',safeName));
   const elig=entry.eligibility??(entry.reviewed?'accepted':entry.extraction?.trust==='ocr-unverified'?'needs_review':'pending_review');
   const state=node('p',entry.error?'unresolved-value':elig==='accepted'?'manual-edit-note':'unresolved-value',entry.error?'Extraction failed · request unchanged':elig==='rejected'?'Rejected · produces no evidence':entry.used?'Previously used · review state shown below':elig==='needs_review'?'OCR text · Needs review':elig==='accepted'?'Accepted · reviewed by you':'Pending review · not yet accepted');state.id=`${entry.id}-status`;card.append(state);
   if(entry.error)card.append(node('p','',entry.error));
   else if(entry.extraction){
    const extraction=entry.extraction;const pair=node('div','claim-grid');const original=node('section','claim-card');original.append(node('h4','','Original file'),node('p','',`${safeName} · ${entry.size.toLocaleString('en-US')} bytes · ${extraction.format.toUpperCase()}`),node('p','brief-note',`Method: ${extraction.method}${extraction.metadata.pageCount?' · '+extraction.metadata.pageCount+' pages':''}. Document formatting is not evidence. This view does not embed active document content.`));
    if(entry.file){if(!entry.url)entry.url=URL.createObjectURL(entry.file);const download=node('a','local-file-link','Open/download original locally');download.href=entry.url;download.download=safeName;original.append(download);}
    const initial=node('details','trace');initial.append(node('summary','','Original extraction (before your corrections)'));const raw=node('pre','original-extraction',extraction.text);initial.append(raw);original.append(initial);
    const review=node('section','claim-card');const label=node('label','field-label','Review or correct extracted text');const text=node('textarea');text.id=`${entry.id}-text`;label.htmlFor=text.id;text.value=entry.text;text.rows=8;text.maxLength=50000;text.setAttribute('aria-describedby',state.id);
    const consent=node('input');consent.type='checkbox';consent.id=`${entry.id}-reviewed`;consent.checked=entry.reviewed&&elig==='accepted';const consentLabel=node('label','check-label');consentLabel.htmlFor=consent.id;consentLabel.append(consent,node('span','','I reviewed this wording against the original, including any corrections.'));
    const apply=node('button','','Use reviewed text · replace request');apply.type='button';apply.id=`${entry.id}-use`;apply.disabled=!mayUseEvidence(entry);
    const rejectBtn=node('button','secondary-button','Reject file');rejectBtn.type='button';rejectBtn.id=`${entry.id}-reject`;
    const rereviewBtn=node('button','secondary-button','Re-review');rereviewBtn.type='button';rereviewBtn.id=`${entry.id}-rereview`;
    const attach=node('button','secondary-button','Add reviewed attachment');attach.type='button';attach.disabled=!mayUseEvidence(entry);
    attach.addEventListener('click',()=>{if(mayUseEvidence(entry)&&onUse(entry,true)){entry.used=true;announce(`${safeName} added as a separate source.`);}});
    const refresh=()=>{
     const cur=entry.eligibility??(entry.reviewed?'accepted':extraction.trust==='ocr-unverified'?'needs_review':'pending_review');
     apply.disabled=!mayUseEvidence(entry);attach.disabled=apply.disabled;
     consent.checked=entry.reviewed&&cur==='accepted';
     state.textContent=cur==='rejected'?'Rejected · produces no evidence':cur==='accepted'?'Reviewed & accepted by you · not a guarantee of extraction accuracy':cur==='needs_review'?'OCR text · Needs review':'Pending review · not yet accepted';
     state.className=cur==='accepted'?'manual-edit-note':'unresolved-value';
    };
    text.addEventListener('input',()=>{onWithdraw(entry.sourceKey);entry.text=text.value;entry.reviewed=false;entry.eligibility='pending_review';consent.checked=false;refresh();});
    consent.addEventListener('change',()=>{if(!consent.checked)onWithdraw(entry.sourceKey);entry.reviewed=consent.checked;entry.eligibility=consent.checked?'accepted':extraction.trust==='ocr-unverified'?'needs_review':'pending_review';refresh();});
    rejectBtn.addEventListener('click',()=>{onWithdraw(entry.sourceKey);entry.reviewed=false;entry.eligibility='rejected';refresh();announce(`${safeName} marked rejected; it produces no evidence.`);});
    rereviewBtn.addEventListener('click',()=>{onWithdraw(entry.sourceKey);entry.reviewed=false;entry.eligibility=extraction.trust==='ocr-unverified'?'needs_review':'pending_review';refresh();announce(`${safeName} reset to pending review.`);});
    apply.addEventListener('click',()=>{if(!mayUseEvidence(entry))return;if(!onUse(entry)){announce('Wait for the current local operation to finish, then use this text.');return;}entry.used=true;announce(`${safeName}: reviewed wording used in the request. No analysis was run automatically.`);refresh();});
    const btnGroup=node('div','button-group');btnGroup.append(apply,attach,rejectBtn,rereviewBtn);
    review.append(label,text,consentLabel,node('p','brief-note','Using this text replaces the current request and makes earlier results stale. Copy manual drafts before replacing. Editing this review text clears its review acknowledgement.'),btnGroup);pair.append(original,review);card.append(pair);
    if(extraction.warnings.length){const warnings=node('ul','inbox-warnings');for(const warning of extraction.warnings)warnings.append(node('li','',warning));card.append(node('h4','','Extraction warnings'),warnings);}
    if(extraction.trust==='ocr-unverified')card.append(node('p','unresolved-value','Unverified OCR must be checked against the original. Never treat unreviewed OCR as settled evidence.'));
   }
   const button=node('button','secondary-button','Remove evidence item');button.type='button';button.setAttribute('aria-label',`Remove evidence item: ${safeName}`);button.addEventListener('click',()=>remove(entry));card.append(button);list.append(card);
  }
 }
 draw();
 return {
  canAdd:()=>entries.length<MAX_INBOX_FILES,
  add(file:File,extraction?:ExtractionResult,error?:string):void{if(entries.length>=MAX_INBOX_FILES){announce('Inbox limit reached: remove an item before importing another (maximum 5).');return;}const entry:ManagedEntry={id:`inbox-${++nextId}`,sourceKey:crypto.randomUUID(),filename:file.name,size:file.size,file:extraction?file:undefined,extraction,text:extraction?.text??'',reviewed:false,eligibility:extraction?.trust==='ocr-unverified'?'needs_review':'pending_review',used:false,error};entries.push(entry);draw();host.hidden=false;get<HTMLElement>('#inbox-title').focus({preventScroll:true});host.scrollIntoView({block:'start'});announce(error?'File could not be extracted. Your request was not changed.':'Extraction ready. Review the text before using it.');},
  clear():void{for(const entry of entries)release(entry);entries.length=0;draw();announce('Evidence inbox cleared.');},
  dispose():void{for(const entry of entries)release(entry);},
 };
}
