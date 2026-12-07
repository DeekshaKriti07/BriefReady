import { StateEffect, StateField, EditorState } from '@codemirror/state';
import { Decoration, EditorView, keymap, placeholder } from '@codemirror/view';
import { minimalSetup } from 'codemirror';
import { MAX_INPUT } from '../worker-bridge/input';
import type {Diagnostic} from '../contract/schemas';
const setMarks=StateEffect.define<Diagnostic[]>();
const marks=StateField.define({
 create:()=>Decoration.none,
 update:(value,tr)=>{
  if(tr.docChanged)value=Decoration.none;
  for(const effect of tr.effects)if(effect.is(setMarks)){
   const unique=new Map<string,Diagnostic>();
   for(const d of effect.value)if(d.quote){const key=`${d.quote.start}:${d.quote.end}`;if(!unique.has(key)||d.status==='warning')unique.set(key,d);}
   value=Decoration.set([...unique.values()].filter(d=>d.quote&&tr.newDoc.sliceString(d.quote.start,d.quote.end)===d.quote.text).map(d=>Decoration.mark({class:`evidence-mark evidence-${d.status}`,attributes:{'data-finding':d.id,role:'button',tabindex:'0','aria-label':`${d.status==='ok'?'Confirmed':'Unclear'}: ${d.quote!.text}. Open finding.`,title:`${d.ruleId}: ${d.quote!.text}`}}).range(d.quote!.start,d.quote!.end)),true);
  }
  return value;
 },provide:field=>EditorView.decorations.from(field),
});
export function createEditor(parent:HTMLElement,onChange:(text:string)=>void,onFinding?:(id:string)=>void){
  const view=new EditorView({parent,state:EditorState.create({extensions:[
    minimalSetup,marks,EditorView.domEventHandlers({click:event=>{const id=(event.target as HTMLElement).closest<HTMLElement>('[data-finding]')?.dataset.finding;if(id)onFinding?.(id);return false;},keydown:event=>{if(event.key!=='Enter'&&event.key!==' ')return false;const id=(event.target as HTMLElement).closest<HTMLElement>('[data-finding]')?.dataset.finding;if(!id)return false;event.preventDefault();onFinding?.(id);return true;}}),EditorView.lineWrapping,placeholder("Paste the client's original project request here…"),
    EditorView.contentAttributes.of({'aria-label':'Client request','aria-describedby':'request-note char-count',spellcheck:'false'}),
    EditorState.transactionFilter.of(tr=>{if(tr.newDoc.length>MAX_INPUT){const note=document.querySelector<HTMLElement>('#request-note');if(note){note.textContent='Request exceeds 20,000 UTF-16 characters. Nothing was changed; shorten the text before pasting.';note.setAttribute('role','alert');}return [];}return tr;}),
    EditorView.updateListener.of(update=>{if(update.docChanged){const note=document.querySelector<HTMLElement>('#request-note');if(note){note.textContent='Original wording matters. Do not paste sensitive or personal data.';note.removeAttribute('role');}onChange(update.state.doc.toString());}}),
    keymap.of([{key:'Tab',run:()=>false}]),
    EditorView.theme({
      '&':{fontSize:'14px',backgroundColor:'var(--surface)'},'.cm-content':{padding:'18px',minHeight:'166px',fontFamily:'inherit',lineHeight:'1.9'},
      '.cm-line':{padding:'0'},'&.cm-focused':{outline:'2px solid var(--wine)',outlineOffset:'2px'},
      '.cm-gutters':{display:'none'},'.cm-placeholder':{color:'var(--muted)'},
    }),
  ]})});
  return {mark:(findings:Diagnostic[])=>view.dispatch({effects:setMarks.of(findings)}),text:()=>view.state.doc.toString(),set:(text:string)=>view.dispatch({changes:{from:0,to:view.state.doc.length,insert:text}}),focus:()=>view.focus(),select:(start:number,end:number)=>{view.dispatch({selection:{anchor:start,head:end},scrollIntoView:true});view.focus();}};
}
