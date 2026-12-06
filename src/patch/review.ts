import { AnalysisSchema, ReviewInputSchema } from '../contract/schemas';
import type { Analysis } from '../contract/schemas';
import { analyze } from '../engine/analyze';

/** Acknowledging a residue span is a human read, never a confirmation or a slot fact. */
export function reviewRequest(input:unknown):Analysis{
  const {source,options,readByYouIds}=ReviewInputSchema.parse(input);
  const result=analyze(source,options);
  const read=new Set(readByYouIds);
  const diagnostics=result.diagnostics.map(d=>d.ruleId==='BR-000'?{...d,readByYou:read.has(d.id)}:d);
  const blockers=[...result.brief.fields.filter(f=>f.status==='unresolved').map(f=>f.slot),...result.conflicts.map(conflict=>conflict.id),...diagnostics.filter(d=>d.ruleId==='BR-000'&&!d.readByYou).map(d=>d.id)];
  return AnalysisSchema.parse({...result,diagnostics,blockers,gate:blockers.length?'BLOCKED':'READY'});
}
