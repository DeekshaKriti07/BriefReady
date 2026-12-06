import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {describe,it,expect} from 'vitest';
const checker=resolve('scripts/check-cleanup.mjs');
function run(files:Record<string,string>,dependencies:Record<string,string>={}){
 const root=mkdtempSync(join(tmpdir(),'briefready-cleanup-'));
 try{
  const contents={'package.json':JSON.stringify({type:'module',dependencies}),'src/main.ts':'',...files};
  for(const [name,content] of Object.entries(contents)){const path=join(root,name);mkdirSync(dirname(path),{recursive:true});writeFileSync(path,content);}
  return spawnSync(process.execPath,[checker],{cwd:root,encoding:'utf8'});
 }finally{rmSync(root,{recursive:true,force:true});}
}
describe('cleanup source graph',()=>{
 it('follows TSX, JS, CSS, query imports, dynamic imports, re-exports and worker URLs',()=>{
  const result=run({'src/main.ts':"import './view'; import('./lazy'); new URL('./worker.ts', import.meta.url);",'src/view.tsx':"import './cursor.js'; import './view.css'; export {engine} from './engine?galaxy';",'src/cursor.js':"import './cursor.css';",'src/cursor.css':'','src/view.css':'','src/engine.ts':'export const engine=1;','src/lazy.ts':'','src/worker.ts':'','src/global.d.ts':'declare const fixture: boolean;'});
  expect(result.status,result.stderr).toBe(0);
  const report=JSON.parse(result.stdout);expect(report.orphanSourceFiles).toEqual([]);expect(report.declarationFiles).toEqual(['src/global.d.ts']);expect(report.reachableSourceFiles).toBe(8);
 });
 it.each(['tsx','js'])('still rejects an unreachable %s source file',ext=>{
  const result=run({['src/orphan.'+ext]:''});expect(result.status).not.toBe(0);expect(result.stderr).toContain('Unreachable application source files');
 });
 it('still rejects missing relative imports',()=>{const result=run({'src/main.ts':"import './missing';"});expect(result.status).not.toBe(0);expect(result.stderr).toContain('Missing ./missing');});
 it('still rejects an unused declared runtime package',()=>{const result=run({}, {unused:'1.0.0'});expect(result.status).not.toBe(0);expect(result.stderr).toContain('Every declared runtime dependency');});
 it('accepts the verified required spring peer without a direct application import',()=>{
  const result=run({'src/main.ts':"import TextEngine from 'spring-text-engine';",'node_modules/spring-text-engine/package.json':JSON.stringify({name:'spring-text-engine',main:'index.js',peerDependencies:{'@react-spring/web':'>=9.0.0'}}),'node_modules/spring-text-engine/index.js':'','node_modules/@react-spring/web/package.json':JSON.stringify({name:'@react-spring/web',main:'index.js'}),'node_modules/@react-spring/web/index.js':''},{'spring-text-engine':'0.1.5','@react-spring/web':'10.1.2'});
  expect(result.status,result.stderr).toBe(0);expect(JSON.parse(result.stdout).requiredPeerProviders).toEqual([{consumer:'spring-text-engine',provider:'@react-spring/web'}]);
 });
 it('rejects a spring provider that is not declared by the installed consumer',()=>{
  const result=run({'src/main.ts':"import TextEngine from 'spring-text-engine';",'node_modules/spring-text-engine/package.json':JSON.stringify({name:'spring-text-engine',main:'index.js'}),'node_modules/spring-text-engine/index.js':''},{'spring-text-engine':'0.1.5','@react-spring/web':'10.1.2'});
  expect(result.status).not.toBe(0);expect(result.stderr).toContain('Installed text engine must declare its spring peer');
 });
});
