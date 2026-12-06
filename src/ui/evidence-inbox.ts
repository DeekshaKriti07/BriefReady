import type {ExtractionResult} from '../contract/schemas';
import {get,node} from './dom';
export const MAX_INBOX_FILES=5;
export interface InboxEntry {id:string;filename:string;size:number;file?:File;extraction?:ExtractionResult;text:string;reviewed:boolean;used:boolean;error?:string;url?:string}
export function mayUseEvidence(entry:InboxEntry):boolean{return Boolean(entry.extraction&&!entry.error&&entry.reviewed&&entry.text.trim()&&entry.text.length<=20000);}
export function createEvidenceInbox(onUse:(entry:InboxEntry)=>boolean){
 const host=get('#evidence-inbox'),list=get('#inbox-list'),status=get('#inbox-status');let nextId=0;const entries:InboxEntry[]=[];
 const announce=(text:string)=>{status.textContent=text;};
 const release=(entry:InboxEntry)=>{if(entry.url)URL.revokeObjectURL(entry.url);};
 const remove=(entry:InboxEntry)=>{release(entry);entries.splice(entries.indexOf(entry),1);draw();get<HTMLButtonElement>('#load-file').focus();announce('Evidence item removed. Text already used in the request is not erased.');};
 function draw():void{
  list.replaceChildren();if(!entries.length)list.append(node('p','brief-note','Your inbox is empty. Import a supported file, review the extracted text, then explicitly use it. Nothing is sent to a cloud service by this UI.'));
  for(const entry of entries){const card=node('article','inbox-item');card.dataset.inboxId=entry.id;card.append(node('h3','',entry.filename));
   const state=node('p',entry.error?'unresolved-value':entry.reviewed?'manual-edit-note':'unresolved-value',entry.error?'Extraction failed · request unchanged':entry.used?'Previously used · review state shown below':entry.extraction?.trust==='ocr-unverified'?'OCR text · Needs review':'Extracted text · Needs review');state.id=`${entry.id}-status`;card.append(state);
   if(entry.error)card.append(node('p','',entry.error));
   else if(entry.extraction){
    const extraction=entry.extraction;const pair=node('div','claim-grid');const original=node('section','claim-card');original.append(node('h4','','Original file'),node('p','',`${entry.filename} · ${entry.size.toLocaleString('en-US')} bytes · ${extraction.format.toUpperCase()}`),node('p','brief-note',`Method: ${extraction.method}${extraction.metadata.pageCount?' · '+extraction.metadata.pageCount+' pages':''}. Document formatting is not evidence. This view does not embed active document content.`));
    if(entry.file){if(!entry.url)entry.url=URL.createObjectURL(entry.file);const download=node('a','local-file-link','Open/download original locally');download.href=entry.url;download.download=entry.filename;original.append(download);}
    const initial=node('details','trace');initial.append(node('summary','','Original extraction (before your corrections)'));const raw=node('pre','original-extraction',extraction.text);initial.append(raw);original.append(initial);
    const review=node('section','claim-card');const label=node('label','field-label','Review or correct extracted text');const text=node('textarea');text.id=`${entry.id}-text`;label.htmlFor=text.id;text.value=entry.text;text.rows=8;text.maxLength=20000;text.setAttribute('aria-describedby',state.id);
    const consent=node('input');consent.type='checkbox';consent.id=`${entry.id}-reviewed`;consent.checked=entry.reviewed;const consentLabel=node('label','check-label');consentLabel.htmlFor=consent.id;consentLabel.append(consent,node('span','','I reviewed this wording against the original, including any corrections.'));
    const apply=node('button','','Use reviewed text · replace request');apply.type='button';apply.id=`${entry.id}-use`;apply.disabled=!mayUseEvidence(entry);
    const refresh=()=>{apply.disabled=!mayUseEvidence(entry);state.textContent=entry.reviewed?'Reviewed by you · not a guarantee of extraction accuracy':extraction.trust==='ocr-unverified'?'OCR text · Needs review':'Extracted text · Needs review';state.className=entry.reviewed?'manual-edit-note':'unresolved-value';};
    text.addEventListener('input',()=>{entry.text=text.value;entry.reviewed=false;consent.checked=false;refresh();});consent.addEventListener('change',()=>{entry.reviewed=consent.checked;refresh();});
    apply.addEventListener('click',()=>{if(!mayUseEvidence(entry))return;if(!onUse(entry)){announce('Wait for the current local operation to finish, then use this text.');return;}entry.used=true;announce(`${entry.filename}: reviewed wording used in the request. No analysis was run automatically.`);refresh();});
    review.append(label,text,consentLabel,node('p','brief-note','Using this text replaces the current request and makes earlier results stale. Copy manual drafts before replacing. Editing this review text clears its review acknowledgement.'),apply);pair.append(original,review);card.append(pair);
    if(extraction.warnings.length){const warnings=node('ul','inbox-warnings');for(const warning of extraction.warnings)warnings.append(node('li','',warning));card.append(node('h4','','Extraction warnings'),warnings);}
    if(extraction.trust==='ocr-unverified')card.append(node('p','unresolved-value','Unverified OCR must be checked against the original. Never treat unreviewed OCR as settled evidence.'));
   }
   const button=node('button','secondary-button','Remove evidence item');button.type='button';button.setAttribute('aria-label',`Remove evidence item: ${entry.filename}`);button.addEventListener('click',()=>remove(entry));card.append(button);list.append(card);
  }
 }
 draw();
 return {
  canAdd:()=>entries.length<MAX_INBOX_FILES,
  add(file:File,extraction?:ExtractionResult,error?:string):void{if(entries.length>=MAX_INBOX_FILES){announce('Inbox limit reached: remove an item before importing another (maximum 5).');return;}const entry:InboxEntry={id:`inbox-${++nextId}`,filename:file.name,size:file.size,file:extraction?file:undefined,extraction,text:extraction?.text??'',reviewed:false,used:false,error};entries.push(entry);draw();host.hidden=false;get<HTMLElement>('#inbox-title').focus({preventScroll:true});host.scrollIntoView({block:'start'});announce(error?'File could not be extracted. Your request was not changed.':'Extraction ready. Review the text before using it.');},
  clear():void{for(const entry of entries)release(entry);entries.length=0;draw();announce('Evidence inbox cleared.');},
  dispose():void{for(const entry of entries)release(entry);},
 };
}
