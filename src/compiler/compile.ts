import type { Brief, Diagnostic, Pack } from '../contract/schemas';

export function compile(pack:Pack, diagnostics:Diagnostic[]): Brief {
  const fields: Brief['fields']=pack.slots.filter(s=>!s.advisory).map(slot=>{
    const evidence=diagnostics.filter(d=>d.slot===slot.id && d.status==='ok' && d.quote);
    if (!evidence.length) return {slot:slot.id,status:'unresolved',value:'To be confirmed',evidenceIds:[]};
    return {slot:slot.id,status:'settled',value:evidence[0]!.quote!.text,evidenceIds:[evidence[0]!.id]};
  });
  return {fields,checklist:fields.filter(f=>f.status==='settled').map(f=>({text:f.value,evidenceIds:f.evidenceIds}))};
}
