import { expect, it } from 'vitest';
import spec from '../fixtures/briefready.fixtures.json';
import { analyze } from '../../src/engine/analyze';

it('does not turn a cooking instruction into a project feature list', () => {
 const source=spec.adversarialText.find(f=>f.id==='NOISE-3')!.input;
 const result=analyze(source,{pack:'website'});
 expect(result.settled).toBe(0);
 expect(result.diagnostics.some(d=>d.status==='ok')).toBe(false);
 expect(result.diagnostics.some(d=>d.ruleId==='BR-000' && d.status==='warning')).toBe(true);
});
it('still accepts a coordinated feature list introduced by a project requirement', () => {
 const result=analyze('Build a website. Visitors should be able to book a call and send a contact message.');
 expect(result.brief.fields.find(f=>f.slot==='features')?.status).toBe('settled');
});
