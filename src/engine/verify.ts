import type {Diagnostic} from '../contract/schemas';
/** Drop corrupt evidence before it can reach builders or display. UTF-16, no normalization. */
export function verifiedDiagnostics(source:string,findings:Diagnostic[]):Diagnostic[]{
 return findings.filter(d=>{
  if(d.status==='error')return d.quote===undefined;
  const q=d.quote;
  return q!==undefined&&Number.isInteger(q.start)&&Number.isInteger(q.end)&&q.start>=0&&q.end>q.start&&q.end<=source.length&&source.slice(q.start,q.end)===q.text;
 });
}
