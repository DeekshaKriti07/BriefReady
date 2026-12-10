import { it,expect } from 'vitest';
import { performance } from 'node:perf_hooks';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { analyze,loadPack } from '../../src/engine/analyze';
import { compile } from '../../src/compiler/compile';
// Team-written stress inputs, not consented corpus, measured on the sandbox CPU.
it('records engine and compile timings at the 20,000 UTF-16 cap',()=>{
 const inputs={short:'Build a modern website quickly',punctuated:('website; simple but with shop + blog + login maybe?? asap pls\n').repeat(340).slice(0,20000),unbroken:'x'.repeat(20000)};
 const records=[];
 for(const [name,source] of Object.entries(inputs)){
  analyze(source);const samples=[];
  for(let i=0;i<20;i++){const t=performance.now();const result=analyze(source);samples.push(performance.now()-t);expect(result.source).toBe(source);}
  const result=analyze(source);const t=performance.now();compile(loadPack('website'),result.diagnostics);
  samples.sort((a,b)=>a-b);records.push({name,utf16:source.length,runs:samples.length,medianMs:samples[10],p95Ms:samples[18],maxMs:samples.at(-1),compileMs:performance.now()-t});
 }
 writeFileSync(join(tmpdir(),'briefready-upgrade-timing.json'),JSON.stringify({environment:'Node 24 sandbox; in-process synthetic fixtures; not browser responsiveness or client corpus',records},null,2)+'\n');
},30000);
