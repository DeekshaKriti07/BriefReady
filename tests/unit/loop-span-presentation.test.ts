import { expect, it } from 'vitest';
import spec from '../fixtures/briefready.fixtures.json';
import { applyPatch } from '../../src/patch/apply';
import { draftFields, draftFieldText } from '../../src/ui/workspace-model';
import { formatReviewedMarkdown, formatReviewedText } from '../../src/ui/exports';

it('lays out each LOOP-v3 feature quote and offset separately and marks manual edits',()=>{
 const v2=applyPatch({source:spec.acceptance.input,reply:spec.replyLoop.v2.reply,replyAuthor:'client',declareReplyContentOwner:true});
 const v3=applyPatch({source:v2.source,reply:spec.replyLoop.v3.reply,replyAuthor:'client',options:v2.options}).analysis;
 const field=draftFields(v3).find(item=>item.slot==='features')!;
 expect(field.value).toBe('book a call\nsend a contact message');
 expect(draftFieldText(field,v3)).toBe('Features:\n“book a call” [148, 159)\n“send a contact message” [164, 186)');
 for(const output of [formatReviewedMarkdown,formatReviewedText]){
  const text=output(v3);
  expect(text).toContain('Features: “book a call” [148, 159) [Verified]');
  expect(text).toContain('Features: “send a contact message” [164, 186) [Verified]');
  expect(text).not.toContain('book a call, send a contact message');
  expect(output(v3,{fields:[{slot:'features',value:'My edit',edited:true}],items:[]})).toContain('Features: My edit [Filled by you');
 }
});
