import {expect,it} from 'vitest';
import {analyze} from '../../src/engine/analyze';
import spec from '../fixtures/briefready.fixtures.json';

it.each(['ASAP','urgent','quickly'])('retains the whole relative date and flags tension with %s', urgency=>{
 const source=spec.contradictions.find(f=>f.id==='CON-2')!.input.replace('ASAP',urgency);
 const a=analyze(source);
 const quote='by 15 March next year';
 const start=source.indexOf(quote);
 expect(a.diagnostics.filter(d=>d.ruleId==='BR-302')).toEqual([expect.objectContaining({status:'warning',quote:{text:quote,start,end:start+quote.length}})]);
 const alert=a.diagnostics.find(d=>d.ruleId==='BR-403');
 expect(alert?.quote?.text).toBe(quote);
 const offset=source.indexOf(urgency);
 expect(alert?.trace).toContain(`Related urgency at [${offset}, ${offset+urgency.length})`);
 expect(a.brief.fields.find(f=>f.slot==='deadline')?.status).toBe('unresolved');
});
