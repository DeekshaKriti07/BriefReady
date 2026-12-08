import {clearStructuredDraft} from './structured-brief';
import {createEvidenceInbox} from './evidence-inbox';
import {activeDecisionForConflict,applyDecisionHistory,reviewDecision} from '../decisions/review';
import {appendDecision,appendReply,startHistory,type SessionRevision} from '../history/session-history';
import { EngineClient } from '../worker-bridge/client';
import type { Analysis,AnalyzeOptions,DecisionRecord,ExtractionProvenance,PatchInput,PatchOutput } from '../contract/schemas';
import { extractFile } from '../extract/extract';
import { createEditor } from './editor';
import { get } from './dom';
import {
  provenanceFromExtraction,
  provenanceOnAcknowledge,
  provenanceOnAnalyze,
  provenanceOnClear,
  provenanceOnManualEdit,
  provenanceOnPatch,
} from './provenance';
import { renderResults,renderPatchSummary,renderScopeChangesPanel } from './results';
interface Session {baseAnalysis:Analysis;analysis:Analysis;options:AnalyzeOptions;readIds:string[];revision:number;provenance?:ExtractionProvenance}
export function startApp(shell:string):void{
  get('#app').innerHTML=shell;
  let engine:EngineClient|undefined;let session:Session|undefined;
  let currentProvenance:ExtractionProvenance|undefined;
  let sessionHistory:SessionRevision[]=[];let transitionIndex=0;let decisionHistory:DecisionRecord[]=[];
  let busy=false;let revision=0;let internalEdit=false;
  const button=get<HTMLButtonElement>('#analyze');
  const loadFileButton=get<HTMLButtonElement>('#load-file');const fileInput=get<HTMLInputElement>('#request-file');
  const apply=get<HTMLButtonElement>('#apply-reply');const reply=get<HTMLTextAreaElement>('#client-reply');
  const replyClient=get<HTMLInputElement>('#reply-client'),replyOwner=get<HTMLInputElement>('#reply-owner');
  const fresh=()=>Boolean(session&&session.revision===revision);
  const refreshReply=()=>{
    const total=(session?.analysis.source.length??0)+1+reply.value.length;
    get('#reply-counter').textContent=`${reply.value.length.toLocaleString('en-US')} reply characters · ${total.toLocaleString('en-US')} / 20,000 combined`;
    apply.disabled=busy||!fresh()||!reply.value.trim()||!replyClient.checked||total>20000;
    get('#reply-hint').textContent=!fresh()?'The request changed. Clarify again before applying a reply.':total>20000?'Combined text exceeds 20,000 characters.':!replyClient.checked?'Declare that this reply was written by the client.':!reply.value.trim()?'Paste the client reply first.':'Your original request will be kept unchanged.';
  };
  const markResultsStale=()=>{
    revision++;window.dispatchEvent(new Event('briefready:sourcechanged'));
    if(session){get('#stale-note').hidden=false;editor.mark([]);}
    document.querySelectorAll<HTMLInputElement>('.read-ack input, input[name^="decision-"]').forEach(input=>{input.disabled=true;});
    document.querySelectorAll<HTMLButtonElement>('[id^="record-decision-"], [id^="clear-decision-"]').forEach(btn=>{btn.disabled=true;});
    refreshReply();
  };
  const onManualSourceEdit=()=>{
    if(internalEdit)return;
    currentProvenance=provenanceOnManualEdit();
    markResultsStale();
  };
  const setEditorProgrammatically=(text:string)=>{
    internalEdit=true;
    try{editor.set(text);}finally{internalEdit=false;}
  };
  const editor=createEditor(get('#editor'),text=>{get('#char-count').textContent=`${text.length.toLocaleString('en-US')} / 20,000`;onManualSourceEdit();},id=>{activate('review');const row=document.getElementById(`finding-${id}`);row?.focus();row?.scrollIntoView({block:'center',behavior:'instant'});});
  const inbox=createEvidenceInbox(entry=>{if(busy||!entry.extraction)return false;setEditorProgrammatically(entry.text);currentProvenance=entry.text===entry.extraction.text?provenanceFromExtraction({...entry.extraction,humanReviewed:true},editor.text()):undefined;markResultsStale();editor.focus();get('#live-status').textContent='Reviewed file text loaded. Clarify request to analyse; corrections do not retain original-file offsets.';return true;});
  get('#clear-inbox').addEventListener('click',()=>{if(!busy)inbox.clear();});
  const optionsFromUI=():AnalyzeOptions=>({declaredContentOwner:get<HTMLInputElement>('#declared-owner').checked,referenceDate:get<HTMLInputElement>('#reference-date').value||undefined});
  const setBusy=(value:boolean)=>{
    busy=value;button.disabled=value||!engine;loadFileButton.disabled=value;get<HTMLButtonElement>('#clear').disabled=value;get('#results').setAttribute('aria-busy',String(value));
    reply.readOnly=value;replyClient.disabled=value;replyOwner.disabled=value;
    document.querySelectorAll<HTMLInputElement>('.read-ack input, input[name^="decision-"]').forEach(input=>{input.disabled=value||!fresh();});
    document.querySelectorAll<HTMLButtonElement>('[id^="clear-decision-"]').forEach(btn=>{btn.disabled=value||!fresh();});
    if(value)document.querySelectorAll<HTMLButtonElement>('[id^="record-decision-"]').forEach(btn=>{btn.disabled=true;});
    refreshReply();
  };
  const recordDecision=(conflictId:string,selectedDiagnosticId?:string,rationale?:string)=>{
    if(!engine||busy||!session||!fresh())return;
    const currentActive=activeDecisionForConflict(session.analysis,decisionHistory,conflictId);
    if(selectedDiagnosticId!==undefined&&currentActive?.selectedDiagnosticId===selectedDiagnosticId)return;
    if(selectedDiagnosticId===undefined&&!currentActive)return;
    try{
      const next=reviewDecision(session.baseAnalysis,decisionHistory,{conflictId,selectedDiagnosticId,rationale});
      const latest=next.history[next.history.length-1];
      decisionHistory=next.history;
      if(latest){
        sessionHistory=appendDecision(sessionHistory,next.analysis,latest.id);
        transitionIndex=Math.max(0,sessionHistory.length-2);
      }
      session={...session,analysis:next.analysis};
      render(true);
      const active=activeDecisionForConflict(next.analysis,decisionHistory,conflictId);
      announce(next.analysis,active?'Conflict decision recorded.':'Conflict decision cleared.');
    }catch(error){
      showError('#error',error);
    }
  };
  const selectRange=(start:number,end:number)=>{
    if(session&&fresh())editor.select(start,end);else get('#live-status').textContent='Source changed. Clarify again before selecting evidence.';
  };
  const handleSelectTransition=(nextIndex:number)=>{
    transitionIndex=nextIndex;
    renderScopeChangesPanel(sessionHistory,transitionIndex,handleSelectTransition,selectRange,decisionHistory);
  };
  const render=(preserveDraft=false)=>{
    if(!session)return;
    editor.mark(session.analysis.diagnostics);
    renderResults(session.analysis,selectRange,(id,read)=>{void acknowledge(id,read);},preserveDraft,session.provenance,sessionHistory,transitionIndex,handleSelectTransition,decisionHistory,recordDecision);refreshReply();
  };
  const announce=(r:Analysis,prefix='Analysis complete.')=>{get('#live-status').textContent=`${prefix} ${r.diagnostics.length} diagnostics. ${r.settled} of ${r.total} decisions settled. ${r.gate==='READY'?'READY FOR REVIEW':'BLOCKED'}.`;};
  const showError=(selector:string,error:unknown)=>{get(selector).hidden=false;get(selector).textContent=error instanceof Error?error.message:'The local check failed. Please try again.';};
  try{
    engine=new EngineClient();button.disabled=true;
    void engine.ready().then(()=>{button.disabled=false;document.body.dataset.workerReady='true';get('#live-status').textContent='Local worker ready. Nothing leaves this browser.';}).catch(error=>{
      button.disabled=false;document.body.dataset.workerReady='false';showError('#error',error);
    });
  }catch{showError('#error',new Error('The local worker could not start. Enable browser Web Worker support and reload.'));button.disabled=true;}
  loadFileButton.addEventListener('click',()=>{if(!busy)fileInput.click();});
  fileInput.addEventListener('change',()=>{void loadSelectedFile();});
  async function loadSelectedFile():Promise<void>{
    const file=fileInput.files?.[0];fileInput.value='';if(!file||busy)return;
    if(!inbox.canAdd()){get('#live-status').textContent='Inbox limit reached. Remove an item before importing another.';return;}
    setBusy(true);get('#live-status').textContent=`Reading ${file.name} locally…`;
    try{const extracted=await extractFile(file);get('#error').hidden=true;inbox.add(file,extracted);get('#live-status').textContent='Extraction ready in the inbox. Your current request is unchanged.';}
    catch(error){inbox.add(file,undefined,error instanceof Error?error.message:'Extraction failed.');get('#live-status').textContent='File extraction failed. Your current request is unchanged.';}
    finally{setBusy(false);}
  }

  get('#clear').addEventListener('click',()=>{
    if(busy)return;inbox.clear();clearStructuredDraft();sessionHistory=[];transitionIndex=0;decisionHistory=[];currentProvenance=provenanceOnClear();setEditorProgrammatically('');session=undefined;get('#results').hidden=true;get('#error').hidden=true;get('#reply-error').hidden=true;get('#patch-summary').hidden=true;
    get('#live-status').textContent='Workspace cleared. Nothing was stored.';get<HTMLInputElement>('#declared-owner').checked=false;get<HTMLInputElement>('#reference-date').value='';
    reply.value='';replyClient.checked=false;replyOwner.checked=false;refreshReply();editor.focus();
  });
  for(const id of ['declared-owner','reference-date'])get(`#${id}`).addEventListener('change',markResultsStale);
  for(const control of [reply,replyClient,replyOwner])control.addEventListener('input',refreshReply);
  button.addEventListener('click',()=>{void run();});apply.addEventListener('click',()=>{void patch();});
  async function run():Promise<void>{
    if(!engine||busy)return;
    const version=revision;const source=editor.text();const options=optionsFromUI();
    const runProvenance=provenanceOnAnalyze(currentProvenance,source);
    const readIds=session?.analysis.source===source?session.readIds:[];
    setBusy(true);button.textContent='Reading locally…';get('#error').hidden=true;get('#live-status').textContent='Checking source wording in the local worker…';
    try{
      const r=await engine.analyze(source,options,readIds);
      if(version!==revision){get('#live-status').textContent='The input changed while reading. Clarify again for current results.';return;}
      sessionHistory=startHistory(r);transitionIndex=0;decisionHistory=[];session={baseAnalysis:r,analysis:r,options,readIds:r.diagnostics.filter(d=>d.ruleId==='BR-000'&&d.readByYou).map(d=>d.id),revision,provenance:runProvenance};
      document.body.dataset.workerReady='true';get('#patch-summary').hidden=true;get('#reply-error').hidden=true;render();announce(r);window.dispatchEvent(new CustomEvent('briefready:analysis',{detail:r}));
      get('#results-title').focus({preventScroll:true});get('#results').scrollIntoView({behavior:'instant',block:'start'});
    }catch(error){showError('#error',error);get('#live-status').textContent='Request could not be analysed.';}
    finally{setBusy(false);button.textContent='Clarify request ↗';}
  }
  async function patch():Promise<void>{
    if(!engine||busy||!session||!fresh()||!replyClient.checked)return;
    const baseline=session;const version=revision;
    const request:PatchInput={source:baseline.analysis.source,reply:reply.value,options:baseline.options,replyAuthor:'client',declareReplyContentOwner:replyOwner.checked,readByYouIds:baseline.readIds};
    setBusy(true);apply.textContent='Applying locally…';get('#reply-error').hidden=true;
    try{
      const p:PatchOutput=await engine.patch(request);
      if(version!==revision){get('#live-status').textContent='The request changed while applying the reply. No patch was committed; clarify again.';return;}
      setEditorProgrammatically(p.source);
      const nextProvenance=provenanceOnPatch(baseline.provenance,baseline.analysis.source,p.source);
      currentProvenance=nextProvenance;
      sessionHistory=appendReply(sessionHistory,p);transitionIndex=Math.max(0,sessionHistory.length-2);revision++;
      const effective=decisionHistory.length?applyDecisionHistory(p.analysis,decisionHistory):p.analysis;
      session={baseAnalysis:p.analysis,analysis:effective,options:p.options,readIds:p.analysis.diagnostics.filter(d=>d.ruleId==='BR-000'&&d.readByYou).map(d=>d.id),revision,provenance:nextProvenance};
      get<HTMLInputElement>('#declared-owner').checked=Boolean(p.options.declaredContentOwner);
      reply.value='';replyClient.checked=false;replyOwner.checked=false;
      render();renderPatchSummary(p);window.dispatchEvent(new CustomEvent('briefready:patch',{detail:{reply:request.reply,owner:Boolean(request.declareReplyContentOwner&&p.options.declaredContentOwner)}}));window.dispatchEvent(new CustomEvent('briefready:analysis',{detail:p.analysis}));announce(p.analysis,'Reply applied.');
      get('#results-title').focus({preventScroll:true});get('#results').scrollIntoView({behavior:'instant',block:'start'});
    }catch(error){showError('#reply-error',error);get('#live-status').textContent='Reply was not applied. Your original request and reply are unchanged.';}
    finally{setBusy(false);apply.textContent='Apply client reply ↗';}
  }
  async function acknowledge(id:string,read:boolean):Promise<void>{
    if(!engine||busy||!session||!fresh())return;
    const baseline=session;const version=revision;
    const readIds=read?[...new Set([...baseline.readIds,id])]:baseline.readIds.filter(item=>item!==id);
    setBusy(true);
    try{
      const r=await engine.analyze(baseline.analysis.source,baseline.options,readIds);
      if(version!==revision)return;
      const effective=decisionHistory.length?applyDecisionHistory(r,decisionHistory):r;
      session={...baseline,baseAnalysis:r,analysis:effective,readIds,provenance:provenanceOnAcknowledge(baseline.provenance)};render(true);
      const control=Array.from(document.querySelectorAll<HTMLInputElement>('.read-ack input')).find(input=>input.dataset.diagnosticId===id);
      // Focus after setBusy(false), so the newly rendered checkbox is enabled.
      queueMicrotask(()=>control?.focus({preventScroll:true}));
      announce(r,read?'Human read acknowledged.':'Human read acknowledgement removed.');
    }catch(error){showError('#error',error);if(session===baseline)render(true);}
    finally{setBusy(false);}
  }
  window.addEventListener('briefready:load',event=>{if(busy)return;const detail=(event as CustomEvent<{text:string;owner:boolean}>).detail;currentProvenance=provenanceOnClear();setEditorProgrammatically(detail.text);markResultsStale();get<HTMLInputElement>('#declared-owner').checked=detail.owner;void run();});
  const tabs=['review','brief','questions','ledger','changes'];
  function activate(name:string,focus=false):void{
    for(const tab of tabs){const active=tab===name;const control=get<HTMLButtonElement>(`#tab-${tab}`);control.setAttribute('aria-selected',String(active));control.tabIndex=active?0:-1;get(`#panel-${tab}`).hidden=!active;if(active&&focus)control.focus();}
  }
  tabs.forEach((name,i)=>{const tab=get(`#tab-${name}`);tab.addEventListener('click',()=>activate(name));tab.addEventListener('keydown',event=>{let index:number|undefined;if(event.key==='ArrowRight')index=(i+1)%tabs.length;if(event.key==='ArrowLeft')index=(i+tabs.length-1)%tabs.length;if(event.key==='Home')index=0;if(event.key==='End')index=tabs.length-1;if(index!==undefined){event.preventDefault();activate(tabs[index]??'review',true);}});});
  window.addEventListener('pagehide',()=>{engine?.dispose();inbox.dispose();});
}
