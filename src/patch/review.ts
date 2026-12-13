import { AnalysisSchema, ReviewInputSchema } from '../contract/schemas';
import type { Analysis, SourceRecord } from '../contract/schemas';
import { analyze, analyzeSources } from '../engine/analyze';

/** Acknowledging a residue span is a human read, never a confirmation or a slot fact. */
export function reviewRequest(input:unknown,sources:readonly SourceRecord[]=[]):Analysis{
  const {source,options,readByYouIds}=ReviewInputSchema.parse(input);
  const result=sources.length ? analyzeSources(sources.map(item => item.role === 'request' ? {...item,text:source} : item),options) : analyze(source,options);
  const read=new Set(readByYouIds);
  const diagnostics=result.diagnostics.map(d=>d.ruleId==='BR-000'?{...d,readByYou:read.has(d.id)}:d);
  const conflictedSlots=new Set(result.conflicts.map(conflict=>conflict.slot));
  const blockers=[...result.brief.fields.filter(f=>f.status==='unresolved'&&!conflictedSlots.has(f.slot)).map(f=>f.slot),...result.conflicts.map(conflict=>conflict.id),...diagnostics.filter(d=>d.ruleId==='BR-000'&&!d.readByYou).map(d=>d.id)];
  return AnalysisSchema.parse({...result,diagnostics,blockers,gate:blockers.length?'BLOCKED':'READY'});
}
