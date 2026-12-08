import { describe, expect, it } from 'vitest';
import { analyze, loadPack } from '../../src/engine/analyze';
import { segment, tokenize } from '../../src/engine/text';
import { matchRules, resolveConflicts } from '../../src/engine/match';
import { validateInput } from '../../src/worker-bridge/input';
import { PackSchema, DiagnosticSchema, BriefSchema, QuestionSchema } from '../../src/contract/schemas';

const golden = 'Build a modern website quickly';
describe('M1 floor golden — user supplied Example 1', () => {
  it('emits exactly the nine specified diagnostics and source positions', () => {
    const r = analyze(golden);
    expect(r.diagnostics.map(d => [d.ruleId, d.status, d.quote && [d.quote.text, d.quote.start, d.quote.end]])).toEqual([
      ['BR-101', 'ok', ['website',15,22]], ['BR-201','warning',['modern',8,14]], ['BR-203','warning',['quickly',23,30]],
      ['BR-302','error',undefined], ['BR-303','error',undefined], ['BR-304','error',undefined], ['BR-305','error',undefined], ['BR-306','error',undefined], ['BR-307','error',undefined],
    ]);
  });
  it('reports one of seven settled, six blockers and BLOCKED without a pseudo-precise percentage', () => {
    const r=analyze(golden);
    expect([r.settled,r.total,r.gate,r.blockers.length]).toEqual([1,7,'BLOCKED',6]);
    expect(r).not.toHaveProperty('percent');
  });
  it('reproduces the golden priorities without changed expectations', () => {
    const r=analyze(golden);
    expect(r.questions.map(q=>[q.ruleId,q.priority])).toEqual([['BR-303',33],['BR-302',31],['BR-304',31],['BR-306',29],['BR-305',26],['BR-307',23],['BR-201',16]]);
    expect(r.questions.find(q=>q.ruleId==='BR-302')?.text).toContain('quickly');
  });
  it('compiles only confirmed source wording, with exact typed holes', () => {
    const r=analyze(golden);
    expect(r.brief.fields).toHaveLength(7);
    expect(r.brief.fields[0]).toEqual({slot:'deliverable',status:'settled',value:'website',evidenceIds:['BR-101:15:22']});
    expect(r.brief.fields.slice(1).every(f=>f.value==='To be confirmed')).toBe(true);
    expect(r.brief.checklist.map(c=>c.text)).toEqual(['website']);
  });
  it('validates every emitted contract', () => {
    const r=analyze(golden);
    r.diagnostics.forEach(d=>expect(DiagnosticSchema.safeParse(d).success).toBe(true));
    r.questions.forEach(q=>expect(QuestionSchema.safeParse(q).success).toBe(true));
    expect(BriefSchema.safeParse(r.brief).success).toBe(true);
  });
});
describe('M1 engine mechanisms — synthetic unit inputs, not corpus', () => {
  it.each([
    ['5 pages. 8 pages.', ['5 pages', '8 pages']],
    ['8 pages. 5 pages.', ['8 pages', '5 pages']],
  ])('keeps contradictory pages unresolved regardless of source order: %s', (source, quotes) => {
    const r = analyze(`😀 ${source} website`);
    expect(r.conflicts).toHaveLength(1);
    expect(r.conflicts[0]?.slot).toBe('pages');
    expect(r.conflicts[0]?.evidence.map(item => item.quote.text)).toEqual(quotes);
    for (const item of r.conflicts[0]?.evidence ?? []) {
      expect(r.source.slice(item.quote.start, item.quote.end)).toBe(item.quote.text);
    }
    expect(r.brief.fields.find(field => field.slot === 'pages')).toEqual({
      slot: 'pages', status: 'unresolved', value: 'To be confirmed', evidenceIds: [],
    });
    expect(r.blockers).toContain('conflict:pages');
    expect(r.gate).toBe('BLOCKED');
  });

  it('does not create a conflict for repeated identical confirmed values', () => {
    const r = analyze('5 pages. 5 pages. website');
    expect(r.conflicts).toEqual([]);
    expect(r.brief.fields.find(field => field.slot === 'pages')?.status).toBe('settled');
  });

  it('validates both packs at load time', () => {
    expect(PackSchema.safeParse(loadPack('website')).success).toBe(true);
    expect(PackSchema.safeParse(loadPack('general')).success).toBe(true);
    expect(loadPack('general').slots.filter(s=>!s.advisory)).toHaveLength(7);
  });
  it('selects a pack internally while preserving an explicit integration override',()=>{
    expect(analyze('Build a website').packId).toBe('website');
    const general=analyze('Prepare a mobile app brief');
    expect(general.packId).toBe('general');
    expect(general.brief.fields.filter(field=>field.status==='settled').map(field=>field.value)).not.toContain('website');
    expect(analyze('Build a website',{pack:'general'}).packId).toBe('general');
  });
  it('retains UTF-16 offsets and segments at required boundaries', () => {
    expect(tokenize('😀 website').map(t=>[t.text,t.start,t.end])).toContainEqual(['website',3,10]);
    expect(segment('a.b!c?d;e\nf').map(s=>s.text)).toEqual(['a','b','c','d','e','f']);
  });
  it('matches token sequences, not substrings', () => {
    expect(analyze('websites').diagnostics.some(d=>d.ruleId==='BR-101'&&d.status==='ok')).toBe(false);
  });
  it('downgrades hedged and negated matches', () => {
    expect(analyze('maybe website').diagnostics.find(d=>d.ruleId==='BR-101')?.status).toBe('warning');
    expect(analyze('not a website').diagnostics.find(d=>d.ruleId==='BR-101')?.status).toBe('warning');
    expect(analyze('not one two three website').diagnostics.find(d=>d.ruleId==='BR-101')?.status).toBe('ok');
  });
  it('downgrades a double-question-mark hedge without altering the source quote', () => {
    const d=analyze('website??').diagnostics.find(d=>d.ruleId==='BR-101');
    expect(d?.status).toBe('warning');expect(d?.quote?.text).toBe('website');
  });
  it('resolves overlaps by longest span, then lower rule ID, retaining a trace', () => {
    const pack=structuredClone(loadPack('website'));
    const clause=segment('modern website')[0];if(!clause)throw new Error('Missing test clause');
    pack.rules=[{id:'BR-101',slot:'deliverable',pattern:{type:'phrase',tokens:['website']},status:'ok',blocking:true},
      {id:'BR-201',slot:'style',pattern:{type:'phrase',tokens:['modern','website']},status:'warning',blocking:false}];
    const longest=resolveConflicts(matchRules(pack,clause));
    expect(longest.map(m=>m.rule.id)).toEqual(['BR-201']);
    expect(longest[0]?.trace.some(t=>t.includes('Overlap discarded: BR-101'))).toBe(true);
    const rule=pack.rules[1];if(!rule)throw new Error('Missing synthetic rule');rule.pattern={type:'phrase',tokens:['website']};
    expect(resolveConflicts(matchRules(pack,clause)).map(m=>m.rule.id)).toEqual(['BR-101']);
  });
  it('keeps greetings and politeness visible in Ignored', () => {
    expect(analyze('hey! website pls').ignored.map(i=>i.text)).toEqual(['hey!','pls']);
  });
  it('emits unrecognised residue without inventing a field', () => {
    const r=analyze('website\nquux');
    expect(r.diagnostics.find(d=>d.ruleId==='BR-000')?.quote?.text).toBe('quux');
    expect(r.brief.fields.find(f=>f.slot==='deliverable')?.value).toBe('website');
  });
  it('requires a user reference date for relative deadline', () => {
    expect(analyze('website by tomorrow').diagnostics.some(d=>d.ruleId==='BR-401')).toBe(true);
    expect(analyze('website by tomorrow',{referenceDate:'2026-12-03'}).diagnostics.some(d=>d.ruleId==='BR-401')).toBe(false);
  });
  it('requires explicit declaration for content owner', () => {
    const source="website. I'll send text and photos";
    expect(analyze(source).brief.fields.find(f=>f.slot==='contentOwner')?.status).toBe('unresolved');
    expect(analyze(source,{declaredContentOwner:true}).brief.fields.find(f=>f.slot==='contentOwner')?.status).toBe('settled');
  });
  it('keeps trace and validates quotes against untouched source', () => {
    const r=analyze(golden);
    for(const d of r.diagnostics){expect(d.trace.length).toBeGreaterThan(0);if(d.quote)expect(golden.slice(d.quote.start,d.quote.end)).toBe(d.quote.text);}
  });
  it('rejects too-long and empty inputs at the bridge boundary', () => {
    expect(()=>validateInput('a'.repeat(50001))).toThrow('50,000');
    expect(()=>validateInput('   ')).toThrow('request');
    expect(()=>validateInput('a'.repeat(50000))).not.toThrow();
  });
});
