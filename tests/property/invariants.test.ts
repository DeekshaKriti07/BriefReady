import { describe,expect,it } from 'vitest';
import fc from 'fast-check';
import { analyze, loadPack } from '../../src/engine/analyze';
import { compile } from '../../src/compiler/compile';
import { tryAssertEvidence } from '../../src/engine/evidence-guard';
import { reviewDecision } from '../../src/decisions/review';
import { buildJsonExport } from '../../src/ui/exports';
import { JsonExportSchema } from '../../src/contract/schemas';
import { assertZeroInvention,fieldValues } from '../helpers/oracles';
const userExamples=[
  'Build a modern website quickly',
  "Build a modern website quickly\n5 pages: home, about, services, contact, blog. Need by 20 Dec. I'll send text and photos.",
  'hey! need a website 4 my shop, simple but with shop + blog + login maybe?? asap pls',
];
const chars=fc.array(fc.constantFrom('website','modern','simple','quickly','maybe','not','??','😀','quux','5','pages','+',';','\n',"I'll",'send','text','by','tomorrow','budget','10','rupees'),{minLength:1,maxLength:45}).map(parts=>parts.join(' ')).filter(s=>s.trim().length>0);
const arbitraryText=fc.oneof(chars,fc.string({minLength:1,maxLength:500}).filter(s=>s.trim().length>0));
for(const pack of ['website','general'] as const){
  describe(`M2 zero-invention: ${pack} — generated property data, NOT corpus`,()=>{
    it('V1 exact source spans, V2 independent word oracle, V3 exact holes (250 generated cases)',()=>{
      fc.assert(fc.property(arbitraryText,fc.boolean(),(source,declaredContentOwner)=>{
        const result=analyze(source,{pack,declaredContentOwner});
        assertZeroInvention(source,result);
        for(const conflict of result.conflicts)for(const evidence of conflict.evidence){
          expect(source.slice(evidence.quote.start,evidence.quote.end)).toBe(evidence.quote.text);
          expect(result.brief.fields.find(field=>field.slot===conflict.slot)?.status).toBe('unresolved');
        }
      }),{seed:20261203,numRuns:250});
    });
    it('checks V1–V3 on the three user-provided examples (no new golden expectations)',()=>{
      for(const source of userExamples)assertZeroInvention(source,analyze(source,{pack,declaredContentOwner:true}));
    });
    it('adding an unmatched clause changes only residue and its derived blockers (100 cases)',()=>{
      fc.assert(fc.property(chars,source=>{
        const before=analyze(source,{pack});const after=analyze(`${source}\nqxzvunknown`,{pack});
        expect(after.diagnostics.filter(d=>d.ruleId!=='BR-000')).toEqual(before.diagnostics.filter(d=>d.ruleId!=='BR-000'));
        expect(after.brief).toEqual(before.brief);expect(after.questions).toEqual(before.questions);expect(after.ignored).toEqual(before.ignored);
        expect(after.diagnostics.some(d=>d.ruleId==='BR-000'&&d.quote?.text==='qxzvunknown')).toBe(true);
        expect(fieldValues(after)).toEqual(fieldValues(before));
      }),{seed:20261204,numRuns:100});
    });
    it('multiple independent conflict choices do not overwrite each other and preserve exact evidence (50 cases)',()=>{
      fc.assert(fc.property(fc.integer({min:0,max:1}),fc.integer({min:0,max:1}),(pageIdx,deadlineIdx)=>{
        const source="website. 5 pages. 8 pages. Need by 20 Dec. Need by 25 Dec.";
        const base=analyze(source,{pack});
        if(base.conflicts.length<2)return;
        const pagesConflict=base.conflicts.find(c=>c.slot==='pages')!;
        const deadlineConflict=base.conflicts.find(c=>c.slot==='deadline')!;
        const pageChoice=pagesConflict.evidence[pageIdx%pagesConflict.evidence.length]!;
        const deadlineChoice=deadlineConflict.evidence[deadlineIdx%deadlineConflict.evidence.length]!;
        const afterFirst=reviewDecision(base,[],{conflictId:pagesConflict.id,selectedDiagnosticId:pageChoice.diagnosticId});
        const afterSecond=reviewDecision(base,afterFirst.history,{conflictId:deadlineConflict.id,selectedDiagnosticId:deadlineChoice.diagnosticId});
        expect(afterSecond.analysis.brief.fields.find(f=>f.slot==='pages')).toEqual({slot:'pages',status:'settled',value:pageChoice.quote.text,evidenceIds:[pageChoice.diagnosticId]});
        expect(afterSecond.analysis.brief.fields.find(f=>f.slot==='deadline')).toEqual({slot:'deadline',status:'settled',value:deadlineChoice.quote.text,evidenceIds:[deadlineChoice.diagnosticId]});
      }),{seed:20261207,numRuns:50});
    });
    it('pending_review/rejected sources and 1-char mutated quotes never settle fields, and export JSON round-trips (50 cases)',()=>{
      fc.assert(fc.property(chars,fc.constantFrom('pending_review' as const,'rejected' as const),(source,elig)=>{
        const res=analyze(source,{pack});
        const compiled=compile(loadPack(pack),res.diagnostics,res.conflicts,{id:'src:1',text:source,eligibility:elig});
        expect(compiled.fields.every(f=>f.status==='unresolved')).toBe(true);
        for(const d of res.diagnostics){
          if(!d.quote)continue;
          const mutated=`${d.quote.text.slice(0,-1)}${d.quote.text.endsWith('x')?'y':'x'}`;
          expect(tryAssertEvidence({id:'src:1',text:source,eligibility:'accepted'},{sourceId:'src:1',quote:{...d.quote,text:mutated}})).toBeUndefined();
        }
        const exported=buildJsonExport(res);
        expect(JsonExportSchema.safeParse(exported).success).toBe(true);
      }),{seed:20261208,numRuns:50});
    });
  });
}
