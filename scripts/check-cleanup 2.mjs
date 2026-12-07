import {readFileSync,readdirSync,existsSync,mkdirSync,writeFileSync,statSync} from 'node:fs';
import {resolve,dirname,relative} from 'node:path';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const files=dir=>readdirSync(dir,{withFileTypes:true}).flatMap(item=>item.isDirectory()?files(dir+'/'+item.name):[dir+'/'+item.name]);
const seen=new Set(),external=new Set();
const isFile=path=>existsSync(path)&&statSync(path).isFile();
const packageName=spec=>spec.startsWith('@')?spec.split('/').slice(0,2).join('/'):spec.split('/')[0];
function visit(file){
 file=resolve(file);if(seen.has(file))return;assert(isFile(file),file);seen.add(file);
 if(!/\.(?:[cm]?[jt]sx?|css)$/.test(file))return;
 const source=readFileSync(file,'utf8');
 // Static import/export, literal dynamic import (including type imports), and worker URLs.
 const paths=[...source.matchAll(/(?:\bfrom\s*|\bimport\s*(?:\(\s*)?|\bnew URL\(\s*)['"]([^'"]+)['"]/g)].map(m=>m[1]);
 for(const spec of paths){
  if(!spec.startsWith('.')){external.add(packageName(spec));continue;}
  // Vite query/hash suffixes affect loading, not the source file's location.
  const path=resolve(dirname(file),spec.split(/[?#]/)[0]);
  const next=['','.ts','.tsx','.js','.jsx','.mjs','.cjs','.css','.json','.d.ts','/index.ts','/index.tsx','/index.js'].map(ext=>path+ext).find(isFile);
  assert(next,'Missing '+spec+' from '+relative(process.cwd(),file));visit(next);
 }
}
visit('src/main.ts');
// Declarations are compiler inputs, not executable entry points. Typecheck validates them.
const declarationFiles=files('src').filter(file=>file.endsWith('.d.ts'));
const orphan=files('src').filter(file=>!file.endsWith('.d.ts')&&!seen.has(resolve(file)));
assert.deepEqual(orphan,[],'Unreachable application source files');
const pkg=JSON.parse(readFileSync('package.json','utf8'));
const used=new Set(external),requiredPeerProviders=[];
// This runtime import requires its host-supplied spring implementation. Verify the
// installed library's manifest rather than exempting an arbitrary unused package.
if(external.has('spring-text-engine')){
 const require=createRequire(resolve('package.json'));
 let dir=dirname(require.resolve('spring-text-engine')),provider;
 while(true){
  const path=resolve(dir,'package.json');
  if(isFile(path)){const candidate=JSON.parse(readFileSync(path,'utf8'));if(candidate.name==='spring-text-engine'){provider=candidate;break;}}
  const parent=dirname(dir);assert.notEqual(parent,dir,'Cannot locate spring-text-engine manifest');dir=parent;
 }
 assert(provider.peerDependencies?.['@react-spring/web'],'Installed text engine must declare its spring peer');
 assert(!provider.peerDependenciesMeta?.['@react-spring/web']?.optional,'Spring peer must be required');
 require.resolve('@react-spring/web');used.add('@react-spring/web');
 requiredPeerProviders.push({consumer:'spring-text-engine',provider:'@react-spring/web'});
}
assert.deepEqual([...used].sort(),Object.keys(pkg.dependencies).sort(),'Every declared runtime dependency must be imported or a verified required peer, and vice versa');
for(const path of ['src/studio','src/studio-entry.ts','src/style.css','src/ui/shell.ts','public/local'])assert(!existsSync(path),'Legacy artifact retained: '+path);
const result={scope:'Static literal import/export and worker-URL reachability; verified required spring peer; declarations inventoried separately and validated by typecheck. Not a full JS parser or unused CSS selector analysis.',reachableSourceFiles:[...seen].filter(file=>!file.endsWith('.d.ts')).length,declarationFiles,orphanSourceFiles:orphan,runtimePackages:[...used].sort(),requiredPeerProviders,runtimeDependenciesAllUsed:true,legacyGroupsAbsent:true};
mkdirSync('evidence',{recursive:true});writeFileSync('evidence/cleanup-checks.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
