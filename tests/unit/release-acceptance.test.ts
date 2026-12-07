import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {analyze,loadPack} from '../../src/engine/analyze';
import {buildBriefText,formatQuestions} from '../../src/ui/exports';
const example='Build a modern website quickly';
export const expectedChat='To clarify your request:\n\n1. Which pages are needed, and how many?\n2. You said “quickly”. What is the specific deadline?\n3. Which features must be included?\n4. What will you check to confirm the work is done?\n5. Who will provide the text and images?';
describe('release acceptance repairs',()=>{
 it('keeps raw field values quote-or-blank while annotating uncertainty in the exported view',()=>{
  const r=analyze(example),text=buildBriefText(r);
  expect(text).toContain('Deliverable: website');
  expect(text).toContain('Deadline: To be confirmed (client wrote “quickly”; no explicit date)');
  expect(text).toContain('Visual style: To be confirmed (client wrote “modern”; advisory)');
  expect(r.brief.fields.find(f=>f.slot==='deadline')?.value).toBe('To be confirmed');
 });
 it('copies the planned top-five chat wording exactly',()=>expect(formatQuestions(analyze(example),'chat')).toBe(expectedChat));
 it('has distinct Markdown and plain-text exports with deterministic ranking',()=>{
  const r=analyze(example);expect(formatQuestions(r,'markdown')).toBe('## Clarification questions\n\n'+expectedChat.split('\n').slice(2).join('\n'));
  expect(formatQuestions(r,'text')).toBe(expectedChat.split('\n').slice(2).join('\n'));
  expect(formatQuestions(analyze(example),'chat')).toBe(formatQuestions(r,'chat'));
 });
 it('configures both packs with seven required decisions and advisory style',()=>{
  for(const name of ['website','general'] as const){const pack=loadPack(name);expect(pack.slots.filter(s=>!s.advisory)).toHaveLength(7);expect(pack.slots.find(s=>s.id==='style')?.advisory).toBe(true);}
 });
 it('never joins separate source quotes into a fabricated field string',()=>{
  const text='website\nwebsite';const r=analyze(text);for(const f of r.brief.fields.filter(f=>f.status==='settled')){expect(r.diagnostics.some(d=>d.status==='ok'&&d.quote&&d.slot===f.slot&&d.quote.text===f.value&&text.slice(d.quote.start,d.quote.end)===f.value)).toBe(true);}
 });
 it('generates and copies a conflict-specific clarification question',()=>{
  const r=analyze('website. 5 pages. 8 pages.');
  const question=r.questions.find(q=>q.slot==='pages');
  expect(question?.text).toBe('You mentioned both “5 pages” and “8 pages”. Which page count should apply?');
  expect(formatQuestions(r,'chat')).toContain(question!.text);
 });
 it('flags clean wording, possible hedges and relative phrases without resolving invented facts',()=>{
  expect(analyze('clean website').diagnostics.some(d=>d.status==='warning'&&d.quote?.text==='clean')).toBe(true);
  for(const text of ['possibly 5 pages','maybe 5 pages','not sure about 5 pages'])expect(analyze(text).brief.fields.find(f=>f.slot==='pages')?.status).toBe('unresolved');
  for(const text of ['Need by Friday','Need by end of month','Need by next week'])expect(analyze(text).brief.fields.find(f=>f.slot==='deadline')?.status).toBe('unresolved');
 });
 it('defines a single verify script and runs verify before E2E in CI with static Netlify routing',()=>{
  const pkg=JSON.parse(readFileSync('package.json','utf8')) as {scripts?:Record<string,string>};
  expect(pkg.scripts?.verify).toBeDefined();
  expect(pkg.scripts?.verify).toContain('typecheck');
  expect(pkg.scripts?.verify).toContain('test');
  expect(pkg.scripts?.verify).toContain('build:judging');
  expect(pkg.scripts?.verify).toContain('check-cleanup.mjs');
  expect(pkg.scripts?.verify).toContain('check:security');
  const ci=readFileSync('.github/workflows/ci.yml','utf8');
  expect(ci).toContain('pnpm verify');
  expect(ci).toContain('pnpm test:e2e');
  const netlify=readFileSync('netlify.toml','utf8');
  for(const route of ['/about','/privacy','/terms','/help'])expect(netlify).toContain(route);
  expect(netlify).toContain('status = 404');
 });
});
