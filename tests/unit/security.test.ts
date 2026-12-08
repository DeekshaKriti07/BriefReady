import { describe,it,expect } from 'vitest';
import { readFileSync,readdirSync } from 'node:fs';
import { join } from 'node:path';
import { analyze } from '../../src/engine/analyze';
import { applyPatch } from '../../src/patch/apply';
function files(dir:string):string[]{return readdirSync(dir,{withFileTypes:true}).flatMap(d=>d.isDirectory()?files(join(dir,d.name)):[join(dir,d.name)]);}
describe('local-only source policy and hostile literal text',()=>{
 it('has no network/storage/eval sinks in application source',()=>{
  for(const file of files('src').filter(p=>/\.(ts|css)$/.test(p))){
   const source=readFileSync(file,'utf8');
   const isStorageModule=file.endsWith('storage.ts');
   expect(source,file).not.toMatch(isStorageModule?/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|sessionStorage|indexedDB|eval)\b/:/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|localStorage|sessionStorage|indexedDB|eval)\b/);
   // The single static shell literal is the only permitted HTML assignment.
   const withoutStaticShell=source.replace("get('#app').innerHTML=shell;",'');
   expect(withoutStaticShell,file).not.toMatch(/\.innerHTML\s*=/);
  }
 });
 it('restricts connections, objects, base URI and forms in delivered CSP',()=>{
  for(const path of ['index.html','vite.config.ts']){
   const source=readFileSync(path,'utf8');
   for(const directive of ["connect-src 'self'","object-src 'none'","base-uri 'none'","form-action 'none'","worker-src 'self'"])expect(source,path).toContain(directive);
   expect(source,path).not.toContain("'unsafe-eval'");
   expect(source,path).toContain("'wasm-unsafe-eval'");
  }
 });
 it('retains hostile input as literal source-backed quotes without decoding',()=>{
  const source='website\n<script>alert(1)</script>\n<img src=x onerror=alert(2)>\n&copy;';
  const result=analyze(source);
  expect(result.source).toBe(source);
  for(const d of result.diagnostics)if(d.quote)expect(d.quote.text).toBe(source.slice(d.quote.start,d.quote.end));
  expect(result.gate).toBe('BLOCKED');
 });
 it('rejects oversized input and oversized combined replies',()=>{
  expect(()=>analyze('x'.repeat(20001))).toThrow();
  expect(()=>applyPatch({source:'x'.repeat(19999),reply:'xx',replyAuthor:'client',options:{},readByYouIds:[],declareReplyContentOwner:false})).toThrow(/20,000/);
 });
});
