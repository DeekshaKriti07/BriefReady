import type { Analysis, FieldChange, PatchResult } from '../contract/schemas';
export function diagnosticDiff(before:Analysis,after:Analysis):Pick<PatchResult,'added'|'removed'|'changed'|'explanations'>{
  const old=new Map(before.diagnostics.map(d=>[d.id,d]));const next=new Map(after.diagnostics.map(d=>[d.id,d]));
  const added=after.diagnostics.filter(d=>!old.has(d.id)).map(d=>d.id);
  const removed=before.diagnostics.filter(d=>!next.has(d.id)).map(d=>d.id);
  const changed=after.diagnostics.filter(d=>old.has(d.id)&&JSON.stringify(d)!==JSON.stringify(old.get(d.id))).map(d=>d.id);
  const explanations:PatchResult['explanations']=[
    ...added.map(diagnosticId=>{
      const d=next.get(diagnosticId);const q=d?.quote;
      return {diagnosticId,reason:q?`Added ${d?.ruleId} ${d?.status}: source evidence [${q.start}, ${q.end}) in the appended reply. ${d?.trace.join('; ')}`:`Added unresolved decision ${d?.slot??d?.ruleId}; no source evidence settles it.`};
    }),
    ...removed.map(diagnosticId=>{
      const d=old.get(diagnosticId);const evidence=after.diagnostics.filter(n=>n.slot===d?.slot&&n.status!=='error');
      return {diagnosticId,reason:`Removed ${d?.ruleId} ${d?.status}: ${evidence.length?`replaced by current evidence ${evidence.map(e=>e.id).join(', ')}`:'no longer emitted after the source was re-evaluated'}.`};
    }),
    ...changed.map(diagnosticId=>{
      const a=old.get(diagnosticId),b=next.get(diagnosticId);
      return {diagnosticId,reason:`Updated ${b?.ruleId}: ${a?.status} → ${b?.status}; current declarations/guard trace applied. ${b?.trace.join('; ')}`};
    }),
  ];
  return {added,removed,changed,explanations};
}
export function fieldDiff(before:Analysis,after:Analysis):FieldChange[]{
  return after.brief.fields.flatMap(field=>{
    const old=before.brief.fields.find(f=>f.slot===field.slot);if(!old||(old.status===field.status&&old.value===field.value))return [];
    return [{slot:field.slot,before:old,after:field,reason:field.status==='settled'?`Updated from confirmed source evidence: ${field.evidenceIds.join(', ')}.`:'No confirmed source evidence remains; To be confirmed.'}];
  });
}
