import {expect,it} from 'vitest';
import {analyze} from '../../src/engine/analyze';
import spec from '../fixtures/briefready.fixtures.json';

it.each(spec.unicodeAndOffsets.filter(f=>f.id==='UNI-5'||f.id==='UNI-6'))('does not attach unrecognized script tokens to the deliverable ($id)', ({input})=>{
 const source=input!;
 const result=analyze(source,{pack:'website'});
 const start=source.indexOf('website');
 expect(result.brief.fields.find(field=>field.slot==='deliverable')?.value).toBe('website');
 expect(result.diagnostics).toContainEqual(expect.objectContaining({slot:'deliverable',status:'ok',quote:{text:'website',start,end:start+7}}));
 expect(result.diagnostics.some(d=>d.ruleId==='BR-000'&&d.status==='warning'&&(d.quote?.end??Infinity)<=start)).toBe(true);
});
