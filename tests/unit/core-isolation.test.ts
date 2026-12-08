import {describe,it,expect} from 'vitest';
import {readFileSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {analyze,loadPack} from '../../src/engine/analyze';
import {coreShell} from '../../src/ui/core-shell';
describe('judging scope — core gate isolated from optional tools',()=>{
 it('has no studio/voice/mapping modules in the recursive engine import graph',()=>{
  const seen=new Set<string>();const visit=(path:string)=>{if(seen.has(path))return;seen.add(path);expect(path).not.toMatch(/\/studio\//);const text=readFileSync(path,'utf8');for(const match of text.matchAll(/(?:from\s*|import\s*)['"](\.[^'"]+)['"]/g)){const base=resolve(dirname(path),match[1]!);const next=['', '.ts','.json'].map(ext=>base+ext).find(existsSync);if(next&&next.endsWith('.ts'))visit(next);}};visit(resolve('src/engine/analyze.ts'));expect(seen.size).toBeGreaterThan(3);
 });
 it('preserves the original seven-required decision acceptance and unsupported blanks without experimental modules',()=>{
  // Decision: 8 total slots, 7 required (including budget), style advisory.
  for(const pack of ['website','general'] as const){const slots=loadPack(pack).slots;expect(slots.length).toBeGreaterThanOrEqual(8);expect(slots.filter(s=>!s.advisory)).toHaveLength(7);expect(slots.find(s=>s.id==='budget')?.advisory).toBe(false);const r=analyze('Build a modern website quickly',{pack});expect([r.total,r.settled,r.gate]).toEqual([7,1,'BLOCKED']);expect(r).not.toHaveProperty('percent');expect(r).toEqual(analyze(r.source,{pack}));expect(analyze('qxzunsupported',{pack}).brief.fields.every(f=>f.value==='To be confirmed')).toBe(true);}
 });
 it('keeps the working workspace controls and excludes retired scanner and example controls',()=>{
  for(const forbidden of ['id="pack"','id="try-example"','id="sample-request"','id="demo-reply"','id="interpretation-example"']){
   expect(coreShell).not.toContain(forbidden);
  }
  for(const retained of ['id="editor"','id="analyze"','id="clear-saved-data"','id="load-demo"','id="project-type"','id="declared-owner"','id="reference-date"','id="evidence-inbox"','id="panel-ledger"','id="panel-changes"','id="client-reply"']){
   expect(coreShell).toContain(retained);
  }
  for(const removedFile of ['src/ui/source-scanner.ts','src/ui/scanner-plan.ts','src/ui/scanner-example.css']){
   expect(existsSync(resolve(removedFile))).toBe(false);
  }
 });
});
