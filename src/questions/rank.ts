import type { Brief, Conflict, Diagnostic, Pack, Question } from '../contract/schemas';
export function rank(pack:Pack,diagnostics:Diagnostic[],brief:Brief,conflicts:Conflict[]=[]):Question[]{
  const questions:Question[]=[];
  for(const slot of pack.slots){
    if(slot.id==='budget'){
      const unknownCurrency=diagnostics.find(d=>d.slot==='budget'&&d.status==='ok'&&d.currency==='UNKNOWN');
      if(unknownCurrency){
        questions.push({ruleId:unknownCurrency.ruleId,slot:'budget',text:`What currency does the “${unknownCurrency.quote?.text ?? ''}” budget use?`,severity:1,weight:slot.weight,dependents:0,priority:10+3*slot.weight});
      }
    }
    if(brief.fields.some(f=>f.slot===slot.id&&f.status==='settled')) continue;
    const conflict=conflicts.find(item=>item.slot===slot.id);
    if(conflict){
      const evidence=conflict.evidence.slice(0,2);
      const diagnostic=diagnostics.find(item=>item.id===evidence[0]?.diagnosticId);
      const severity=2 as const;
      const dependents=diagnostics.filter(d=>d.dependencies.includes(slot.id)).length;
      const quoted=evidence.map(item=>`“${item.quote.text}”`);
      const text=slot.id==='pages'&&quoted.length===2?`You mentioned both ${quoted[0]} and ${quoted[1]}. Which page count should apply?`:`You mentioned competing ${slot.label.toLowerCase()} values: ${quoted.join(' and ')}. Which should apply?`;
      questions.push({ruleId:diagnostic?.ruleId??'BR-000',slot:slot.id,text,severity,weight:slot.weight,dependents,priority:10*severity+3*slot.weight+2*dependents});
      continue;
    }
    const relevant=diagnostics.filter(d=>d.slot===slot.id&&d.status!=='ok'&&d.ruleId!=='BR-401');
    const chosen=[...relevant].sort((a,b)=>(a.status==='error'?0:1)-(b.status==='error'?0:1)||a.ruleId.localeCompare(b.ruleId))[0];
    if(!chosen)continue;
    const urgencyWithoutDate = chosen.ruleId === 'BR-203' && slot.id === 'deadline';
    const severity=chosen.status==='error'||urgencyWithoutDate?2:1;
    const dependents=diagnostics.filter(d=>d.dependencies.includes(slot.id)).length;
    const vague=slot.id==='deadline'?relevant.find(d=>d.ruleId==='BR-203')?.quote?.text:undefined;
    const style=slot.advisory?relevant.map(d=>d.quote?.text).filter(Boolean).join(', '):undefined;
    const text=vague?(pack.id==='website'?`What date do you need it live by? You mentioned “${vague}”.`:`You said “${vague}”. What is the specific deadline?`):style?`What does “${style}” mean to you?`:slot.question??`Please confirm: ${slot.label}.`;
    questions.push({ruleId:urgencyWithoutDate?(pack.rules.find(rule=>rule.slot===slot.id&&rule.status==='ok')?.id??chosen.ruleId):chosen.ruleId,slot:slot.id,text,severity,weight:slot.weight,dependents,priority:10*severity+3*slot.weight+2*dependents});
  }
  return questions.sort((a,b)=>b.priority-a.priority||a.ruleId.localeCompare(b.ruleId));
}
