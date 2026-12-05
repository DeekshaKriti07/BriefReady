import type { Brief, Diagnostic, Pack, Question } from '../contract/schemas';
export function rank(pack:Pack,diagnostics:Diagnostic[],brief:Brief):Question[]{
  const questions:Question[]=[];
  for(const slot of pack.slots){
    if(brief.fields.some(f=>f.slot===slot.id&&f.status==='settled')) continue;
    const relevant=diagnostics.filter(d=>d.slot===slot.id&&d.status!=='ok'&&d.ruleId!=='BR-401');
    const chosen=[...relevant].sort((a,b)=>(a.status==='error'?0:1)-(b.status==='error'?0:1)||a.ruleId.localeCompare(b.ruleId))[0];
    if(!chosen)continue;
    const severity=chosen.status==='error'?2:1;
    const dependents=diagnostics.filter(d=>d.dependencies.includes(slot.id)).length;
    const vague=slot.id==='deadline'?relevant.find(d=>d.ruleId==='BR-203')?.quote?.text:undefined;
    const style=slot.advisory?relevant.map(d=>d.quote?.text).filter(Boolean).join(', '):undefined;
    const text=vague?`You said “${vague}”. What is the specific deadline?`:style?`What does “${style}” mean to you?`:slot.question??`Please confirm: ${slot.label}.`;
    questions.push({ruleId:chosen.ruleId,slot:slot.id,text,severity,weight:slot.weight,dependents,priority:10*severity+3*slot.weight+2*dependents});
  }
  return questions.sort((a,b)=>b.priority-a.priority||a.ruleId.localeCompare(b.ruleId));
}
