import { describe,expect,it } from 'vitest';
import fc from 'fast-check';
import { analyze } from '../../src/engine/analyze';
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
  });
}
