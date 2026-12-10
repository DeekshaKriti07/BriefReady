import type {Analysis} from '../contract/schemas';
import {mountMirrorView} from '../delivery/mirror';
import {node} from './dom';
import {combineReplyDraft,deskTabs,exampleConflictSource,exampleQuestions,locateUniqueQuote,safeImage,validRegion,type DeskTab,type Region} from './feature-desk-model';
import {createBrowserVoiceEnvironment,MAX_REQUEST_PLUS_REPLY_CHARS,VoiceAssistantController} from './voice-assistant';
import './feature-desk.css';

/** Companion UI layer. Browser speech APIs are consent-gated and never auto-confirm requirements. */
export function mountFeatureDesk():()=>void{
 const rail=document.querySelector<HTMLElement>('.fd-workflow-nav'),desk=document.querySelector<HTMLElement>('#feature-desk');
 if(!rail||!desk)return()=>{};
 const query=<T extends HTMLElement=HTMLElement>(id:string)=>{const el=document.getElementById(id);if(!el)throw new Error('Feature desk element missing: '+id);return el as T;};
 const abort=new AbortController(),signal=abort.signal;
 const listen=(target:EventTarget,event:string,fn:EventListener)=>target.addEventListener(event,fn,{signal});
 let disposed=false,analysis:Analysis|undefined,questions:Array<{id?:string;text:string}>=[],questionIndex=0,questionMode:'analysis'|'example'|'none'='none',sourceFresh=false;
 const moveTo=(el:HTMLElement)=>{el.scrollIntoView({block:'start',behavior:'instant'});el.focus({preventScroll:true});};
 const show=(name:DeskTab,focus=false)=>{for(const tab of deskTabs){const selected=tab===name;const control=query<HTMLButtonElement>('fd-tab-'+tab);control.setAttribute('aria-selected',String(selected));control.tabIndex=selected?0:-1;query('fd-panel-'+tab).hidden=!selected;if(selected&&focus)control.focus();}};
 for(const [i,name] of deskTabs.entries()){
  const control=query('fd-tab-'+name);listen(control,'click',()=>show(name));listen(control,'keydown',event=>{const e=event as KeyboardEvent;let index:number|undefined;if(e.key==='ArrowRight')index=(i+1)%deskTabs.length;if(e.key==='ArrowLeft')index=(i+deskTabs.length-1)%deskTabs.length;if(e.key==='Home')index=0;if(e.key==='End')index=deskTabs.length-1;if(index!==undefined){e.preventDefault();show(deskTabs[index]!,true);}});
 }
 function go(name:string):void{
  query('fd-navigation-status').textContent='';
  if(name==='compare'||name==='voice'){show(name);moveTo(query('fd-title'));return;}
  if(name==='request'){moveTo(query('workspace-title'));document.querySelector<HTMLElement>('#editor .cm-content')?.focus();return;}
  if(name==='inbox'){moveTo(query('inbox-title'));return;}
  if(query('results').hidden){query('fd-navigation-status').textContent='Clarify a request first to open its '+name+' view. The editor is ready below.';return;}
  const control=document.getElementById('tab-'+name) as HTMLButtonElement|null;if(control){control.click();moveTo(control);}
 }
 listen(rail,'click',event=>{const el=(event.target as Element).closest<HTMLElement>('[data-fd-go]');if(el)go(el.dataset.fdGo!);});
 listen(desk,'click',event=>{const el=(event.target as Element).closest<HTMLElement>('[data-fd-go]');if(el)go(el.dataset.fdGo!);});
 // Delivery Verifier & Mirror View controller + screenshot fallback controls.
 const mirror=mountMirrorView(desk,signal,()=>analysis);
 type Side='reference'|'build';
 const sides:Side[]=['reference','build'];
 const images:Partial<Record<Side,{name:string;example:boolean;version:number}>>={};
 const generations:Record<Side,number>={reference:0,build:0};
 const getRegion=(side:Side):Region|undefined=>{const values=['x','y','width','height'].map(key=>query<HTMLInputElement>(`fd-${side}-${key}`).value);if(values.some(v=>v.trim()===''))return;const r={x:Number(values[0]),y:Number(values[1]),width:Number(values[2]),height:Number(values[3])};return validRegion(r)?r:undefined;};
 const drawRegion=(side:Side)=>{const r=getRegion(side),box=query('fd-'+side+'-stage').querySelector<HTMLElement>('.fd-region-box')!;box.hidden=!r;if(r){box.style.left=r.x+'%';box.style.top=r.y+'%';box.style.width=r.width+'%';box.style.height=r.height+'%';}};
 const setRegion=(side:Side,r?:Region)=>{for(const key of ['x','y','width','height'] as const)query<HTMLInputElement>(`fd-${side}-${key}`).value=r?String(Math.round(r[key]*10)/10):'';drawRegion(side);};
 const setImage=(side:Side,url:string,name:string,example:boolean)=>{const stage=query('fd-'+side+'-stage'),img=query<HTMLImageElement>('fd-'+side+'-image');img.src=url;img.alt=(side==='reference'?'Reference: ':'Delivery: ')+name;images[side]={name,example,version:generations[side]};stage.querySelector<HTMLElement>('.fd-empty-image')!.hidden=true;stage.querySelector<HTMLElement>('.fd-image-transform')!.hidden=false;query<HTMLInputElement>('fd-'+side+'-zoom').value='100';stage.querySelector<HTMLElement>('.fd-image-transform')!.style.width='100%';query('fd-'+side+'-zoom-value').textContent='100%';setRegion(side);};
 for(const side of sides){
  const paneSide=side==='build'?'delivery':'reference';
  const input=query<HTMLInputElement>(`mv-${paneSide}-file`);
  listen(input,'change',()=>{const modeSelect=query<HTMLSelectElement>(`mv-${paneSide}-mode`);if(modeSelect.value!=='screenshot')return;const file=input.files?.[0];if(!file)return;const token=++generations[side];if(!safeImage(file)){query(`mv-${paneSide}-status`).textContent='Choose a PNG or JPG under 8 MB.';input.value='';return;}const reader=new FileReader();reader.onload=()=>{if(disposed||generations[side]!==token)return;const url=String(reader.result),test=new Image();test.onload=()=>{if(disposed||generations[side]!==token)return;setImage(side,url,file.name,false);query(`mv-${paneSide}-status`).textContent=`Approximate · fallback screenshot (${file.name}).`;};test.src=url;};reader.readAsDataURL(file);});
  for(const key of ['x','y','width','height'])listen(query(`fd-${side}-${key}`),'input',()=>drawRegion(side));
  listen(query('fd-'+side+'-zoom'),'input',()=>{const value=query<HTMLInputElement>('fd-'+side+'-zoom').value;query('fd-'+side+'-stage').querySelector<HTMLElement>('.fd-image-transform')!.style.width=value+'%';query('fd-'+side+'-zoom-value').textContent=value+'%';});
 }
 // Real browser speech integration (feature-detected, consent-gated) with always-available typing fallback.
 const voiceCard=desk.querySelector<HTMLElement>('.fd-voice-card')!;
 const voiceTranscript=query<HTMLTextAreaElement>('fd-transcript');
 const voiceConsent=query<HTMLInputElement>('fd-voice-consent');
 const voiceLang=query<HTMLSelectElement>('fd-voice-lang');
 const voiceStart=query<HTMLButtonElement>('fd-voice-start');
 const voiceStop=query<HTMLButtonElement>('fd-voice-stop');
 const voiceCancel=query<HTMLButtonElement>('fd-voice-cancel');
 const voiceRead=query<HTMLButtonElement>('fd-voice-read');
 const voiceInterim=query('fd-voice-interim');
 const voiceError=query('fd-voice-error');
 const syncVoiceButtons=(snap=voiceController.getSnapshot())=>{
  const active=snap.state==='requesting'||snap.state==='listening'||snap.state==='stopping';
  voiceStart.disabled=!snap.recognitionSupported||!voiceConsent.checked||!questions.length||active;
  voiceStop.disabled=snap.state!=='requesting'&&snap.state!=='listening';
  voiceCancel.disabled=!active;
  voiceRead.disabled=!snap.synthesisSupported||active||!questions.length;
 };
 const voiceController=new VoiceAssistantController(createBrowserVoiceEnvironment(),{
  getTranscript:()=>voiceTranscript.value,
  setTranscript:(value)=>{voiceTranscript.value=value;},
  onFinalTranscript:()=>{
   query<HTMLInputElement>('fd-answer-reviewed').checked=false;
   query('fd-transcript-origin').textContent='Dictated draft (editable, unverified) · review numbers, dates and negations before transfer.';
   refreshTransfer();
  },
  onStateChange:(snap)=>{
   query('fd-voice-support-tag').textContent=snap.recognitionSupported?'BROWSER SPEECH / TYPING AVAILABLE':'TYPING AVAILABLE / SPEECH UNSUPPORTED';
   query('fd-voice-state').textContent=snap.statusText;
   voiceCard.dataset.state=snap.state;
   syncVoiceButtons(snap);
   voiceInterim.hidden=!snap.interimText;
   voiceInterim.textContent=snap.interimText?'Interim speech (not saved): '+snap.interimText:'';
   voiceError.hidden=!snap.errorText;
   voiceError.textContent=snap.errorText;
   query('fd-record-note').textContent=snap.recognitionSupported
    ?(snap.voiceNote||'Click Start listening to open microphone dictation when ready.')
    :'Speech recognition is unavailable in this browser. Type your answer below.';
  },
 });
 function renderQueue():void{
  query('fd-question-origin').textContent=questionMode==='example'?'ILLUSTRATIVE EXAMPLE QUESTIONS · not generated from your request.':questionMode==='analysis'?(sourceFresh?'Questions from the latest analysis.':'Request changed · these questions are stale. Clarify again before using them.'):'Analyse a request to load its questions, or load a labelled example.';
  const list=query('fd-voice-queue');list.replaceChildren();questions.forEach((item,index)=>{const li=node('li'),button=node('button','',item.text);button.type='button';button.setAttribute('aria-current',String(index===questionIndex));if(item.id)button.dataset.questionId=item.id;listen(button,'click',()=>{voiceController.cancelListening();questionIndex=index;query<HTMLInputElement>('fd-answer-reviewed').checked=false;renderQueue();refreshTransfer();});li.append(button);list.append(li);});query('fd-current-question').textContent=questions[questionIndex]?.text??'Start with the question.';query('fd-voice-position').textContent=questions.length?`${questionMode==='example'?'EXAMPLE / ':''}QUESTION ${questionIndex+1} OF ${questions.length}`:'NO QUESTION SELECTED';
  syncVoiceButtons();
 }
 function refreshTransfer():void{const text=voiceTranscript.value;query<HTMLButtonElement>('fd-transfer-answer').disabled=!text.trim()||!query<HTMLInputElement>('fd-answer-reviewed').checked||!sourceFresh||questionMode!=='analysis'||!questions.length;}
 const onAnalysis=(event:Event)=>{voiceController.cancelListening();analysis=(event as CustomEvent<Analysis>).detail;sourceFresh=true;questions=analysis.questions.map(q=>({id:q.ruleId,text:q.text}));questionMode='analysis';questionIndex=Math.min(questionIndex,Math.max(0,questions.length-1));query<HTMLInputElement>('fd-answer-reviewed').checked=false;renderQueue();refreshTransfer();mirror.setAnalysis(analysis);};
 const onSourceChange=()=>{voiceController.cancelListening();sourceFresh=false;query<HTMLInputElement>('fd-answer-reviewed').checked=false;renderQueue();refreshTransfer();};
 listen(window,'briefready:analysis',onAnalysis);listen(window,'briefready:sourcechanged',onSourceChange);
 listen(window,'briefready:route',()=>{if(document.body.dataset.route!=='workspace')voiceController.cancelListening();});
 listen(window,'pagehide',()=>voiceController.cancelListening());
 listen(voiceConsent,'change',()=>voiceController.setConsent(voiceConsent.checked));
 listen(voiceStart,'click',()=>{voiceController.startListening(voiceLang.value);});
 listen(voiceStop,'click',()=>{voiceController.stopListening();});
 listen(voiceCancel,'click',()=>{voiceController.cancelListening();});
 listen(voiceRead,'click',()=>{const q=questions[questionIndex]?.text;if(q)voiceController.readQuestionAloud(q);});
 listen(query('fd-voice-example'),'click',()=>{voiceController.cancelListening();questions=exampleQuestions.map(text=>({text}));questionMode='example';questionIndex=0;query<HTMLInputElement>('fd-answer-reviewed').checked=false;renderQueue();refreshTransfer();query('fd-voice-status').textContent='Example mode. Example answers cannot be transferred into your real request.';});
 listen(voiceTranscript,'input',()=>{query<HTMLInputElement>('fd-answer-reviewed').checked=false;query('fd-transcript-origin').textContent='Typed draft · unverified and not yet added to the request.';refreshTransfer();});listen(query('fd-answer-reviewed'),'change',refreshTransfer);
 listen(query('fd-next-question'),'click',()=>{if(!questions.length){query('fd-voice-status').textContent='Analyse a request or load example questions first.';return;}voiceController.cancelListening();questionIndex=(questionIndex+1)%questions.length;query<HTMLInputElement>('fd-answer-reviewed').checked=false;renderQueue();refreshTransfer();query('fd-voice-status').textContent='Question changed. Your draft is kept; review whether it answers this question.';});
 listen(query('fd-clear-answer'),'click',()=>{voiceController.cancelListening();voiceTranscript.value='';query<HTMLInputElement>('fd-answer-reviewed').checked=false;refreshTransfer();query('fd-voice-status').textContent='Answer draft cleared. Existing request and reply composer are unchanged.';});
 listen(query('fd-transfer-answer'),'click',()=>{refreshTransfer();if(query<HTMLButtonElement>('fd-transfer-answer').disabled)return;const reply=document.querySelector<HTMLTextAreaElement>('#client-reply');if(!reply||reply.readOnly){query('fd-voice-status').textContent='The reply composer is busy or unavailable. Wait for the operation to finish.';return;}const text=voiceTranscript.value,combined=combineReplyDraft(reply.value,text);if((analysis?.source.length??0)+1+combined.length>MAX_REQUEST_PLUS_REPLY_CHARS){query('fd-voice-status').textContent=`This answer would exceed the combined ${MAX_REQUEST_PLUS_REPLY_CHARS.toLocaleString('en-US')}-character limit. Shorten the draft first.`;return;}reply.value=combined;reply.dispatchEvent(new Event('input',{bubbles:true}));query<HTMLInputElement>('fd-answer-reviewed').checked=false;voiceTranscript.value='';refreshTransfer();query('fd-voice-status').textContent='Exact wording added to the reply draft. Authorship was not asserted and the reply was not applied.';moveTo(reply);});
 // Conflict and reply examples are separated from all actual source state.
 listen(query('fd-conflict-example'),'click',()=>{
  const host=query('fd-conflict-content');host.replaceChildren(node('p','fd-status-tag','ILLUSTRATIVE EXAMPLE / NOT YOUR REQUEST'));const pair=node('div','fd-pair');
  for(const [i,quote] of ['5 pages','8 pages'].entries()){const location=locateUniqueQuote(exampleConflictSource,quote)!;const card=node('article','fd-claim-card');card.append(node('span','fd-kicker','CLAIM '+(i+1)),node('h4','fd-unresolved','Not selected'),node('blockquote','',`“${quote}”`));const button=node('button','secondary-button',`Example source · line ${location.line} · [${location.start}, ${location.end})`);button.type='button';listen(button,'click',()=>{const source=query('fd-example-source');source.replaceChildren(document.createTextNode(exampleConflictSource.slice(0,location.start)),node('mark','',quote),document.createTextNode(exampleConflictSource.slice(location.end)));moveTo(source);});card.append(button);pair.append(card);}host.append(pair);const source=node('pre','fd-example-source',exampleConflictSource);source.id='fd-example-source';source.tabIndex=-1;host.append(source);
  const group=node('fieldset','fd-decision-form'),legend=node('legend','','Review outcome · example only');group.append(legend);for(const [value,label] of [['clarify','Ask which scope applies'],['first','Propose the first claim'],['second','Propose the second claim']]){const wrap=node('label','fd-check'),input=node('input');input.type='radio';input.name='fd-example-decision';input.value=value!;wrap.append(input,document.createTextNode(label!));group.append(wrap);}const save=node('button','secondary-button','Record example review'),status=node('p','fd-unresolved','To be confirmed · no decision selected.');save.type='button';status.setAttribute('role','status');listen(save,'click',()=>{const choice=group.querySelector<HTMLInputElement>('input:checked');status.textContent=choice?'Example review noted locally. Real source, engine decisions and readiness remain unchanged.':'Choose a review outcome first. Neither claim is selected automatically.';});group.append(save,status);host.append(group);
 });
 for(const control of desk.querySelectorAll<HTMLButtonElement>('[data-mapping-preview]'))listen(control,'click',()=>{
  const mode=control.dataset.mappingPreview!;desk.querySelectorAll<HTMLButtonElement>('[data-mapping-preview]').forEach(b=>b.setAttribute('aria-pressed',String(b===control)));const host=query('fd-mapping-content');host.replaceChildren(node('p','fd-status-tag','ILLUSTRATIVE UI EXAMPLE / NOT A LIVE MAPPING'));const pair=node('div','fd-pair'),question=node('article','fd-claim-card'),reply=node('article','fd-claim-card');question.append(node('span','fd-kicker','DESTINATION QUESTION'),node('h4','',mode==='mapped'?'How many pages are needed?':mode==='ambiguous'?'Page count or launch date?':'No question assigned'));const text=mode==='mapped'?'We need 5 pages.':mode==='ambiguous'?'Make it five.':'Thanks for checking.';reply.append(node('span','fd-kicker','EXAMPLE REPLY'),node('blockquote','',`“${text}”`),node('p','fd-caption',`Example reply · line 1 · [0, ${text.length})`));pair.append(question,reply);host.append(pair,node('p',mode==='mapped'?'fd-caption':'fd-unresolved',mode==='mapped'?'Mapped presentation example. A real mapping still requires a validated engine feed and source review.':mode==='ambiguous'?'Ambiguous · no unique destination selected. To be confirmed.':'Unmapped · this reply does not settle a displayed decision.'));
 });
 const ocr=query<HTMLTextAreaElement>('fd-ocr-correction'),ocrReview=query<HTMLInputElement>('fd-ocr-review');listen(ocr,'input',()=>{ocrReview.checked=false;query('fd-ocr-status').textContent='Example correction changed · needs review again. No real OCR is enabled.';});listen(ocrReview,'change',()=>{query('fd-ocr-status').textContent=ocrReview.checked?'Example review acknowledged · not imported, verified or promoted to evidence.':'Needs review · OCR is not enabled for real imports.';});
 renderQueue();refreshTransfer();
 return()=>{disposed=true;mirror.dispose();voiceController.dispose();abort.abort();rail.remove();desk.remove();};
}
