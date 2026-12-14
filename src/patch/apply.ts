import { PatchInputSchema, PatchOutputSchema } from '../contract/schemas';
import type { PatchOutput, SourceRecord } from '../contract/schemas';
import { tryAssertEvidence } from '../engine/evidence-guard';
import { reviewRequest } from './review';
import { diagnosticDiff,fieldDiff } from './diff';
import { mapReply } from './map-reply';

export function applyPatch(input:unknown,sources:readonly SourceRecord[]=[]):PatchOutput{
  const request=PatchInputSchema.parse(input);
  const before=reviewRequest({source:request.source,options:request.options,readByYouIds:request.readByYouIds},sources);
  const source=request.source+'\n'+request.reply;
  const preliminary=reviewRequest({source,options:request.options,readByYouIds:request.readByYouIds},sources);
  const replySrc={id:'src:reply',text:source,eligibility:'accepted' as const};
  const hasReplyOwner=preliminary.diagnostics.some(d=>(!d.sourceId||d.sourceId==='src:request:1')&&d.slot==='contentOwner'&&d.ruleId==='BR-305'&&d.quote&&d.quote.start>=request.source.length+1&&Boolean(tryAssertEvidence(replySrc,{sourceId:replySrc.id,quote:d.quote})));
  const options={...request.options,declaredContentOwner:Boolean(request.options.declaredContentOwner||(request.declareReplyContentOwner&&hasReplyOwner))};
  const after=options.declaredContentOwner!==Boolean(request.options.declaredContentOwner)?reviewRequest({source,options,readByYouIds:request.readByYouIds},sources):preliminary;
  const replyMapping=mapReply(before,after,request.source.length+1);
  return PatchOutputSchema.parse({
    source,brief:after.brief,...diagnosticDiff(before,after),
    beforeSettled:before.settled,afterSettled:after.settled,total:after.total,
    gate:after.gate,blockers:after.blockers,
    analysis:after,options,fieldChanges:fieldDiff(before,after),replyMapping,
  });
}
