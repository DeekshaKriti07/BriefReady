import { describe,expect,it } from 'vitest';
import fc from 'fast-check';
import { analyze } from '../../src/engine/analyze';
import { assertZeroInvention,fieldValues } from '../helpers/oracles';
// Generated structural mechanism tests, NOT supplied client requests, NOT an evaluation corpus.
// Each generator emits one slot's isolated clause. Mapping is independent of production packs.
const atoms=fc.record({pages:fc.integer({min:1,max:30}),day:fc.integer({min:1,max:28}),budget:fc.integer({min:1,max:99999}),nonce:fc.integer({min:1,max:99999})});
for(const pack of ['website','general'] as const){
 describe(`M2 clause-deletion property: ${pack} — NOT corpus baseline`,()=>{
  it('deleting each isolated supporting clause reverts only that field (120 generated arrangements)',()=>{
    fc.assert(fc.property(atoms,fc.boolean(),(a,reverse)=>{
      let clauses=[
        {slot:'deliverable',text:'website'},
        pack==='website'?{slot:'pages',text:`${a.pages} pages`}:{slot:'audience',text:'for customers'},
        {slot:'features',text:`features: qfeature${a.nonce} + zfeature${a.nonce}`},
        {slot:'contentOwner',text:`I'll send qcontent${a.nonce}`},
        {slot:'deadline',text:`Need by ${a.day} Dec`},
        {slot:'done',text:`done when qaccepted${a.nonce}`},
        {slot:'budget',text:`${a.budget} rupees`},
      ];
      if(reverse)clauses=clauses.reverse();
      const options={pack,declaredContentOwner:true};
      const source=clauses.map(c=>c.text).join('\n');const before=analyze(source,options);
      expect(before.settled).toBe(clauses.length);assertZeroInvention(source,before);
      for(const [index,removed] of clauses.entries()){
        const afterSource=clauses.filter((_,i)=>i!==index).map(c=>c.text).join('\n');
        const after=analyze(afterSource,options);assertZeroInvention(afterSource,after);
        expect(fieldValues(after)).toEqual(fieldValues(before).map(f=>f.slot===removed.slot?{slot:f.slot,status:'unresolved',value:'To be confirmed'}:f));
        expect(after.settled).toBe(before.settled-1);
      }
    }),{seed:20261205,numRuns:120});
  },20000);
 });
}
