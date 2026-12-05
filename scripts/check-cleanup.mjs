import {readFileSync,readdirSync,existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,dirname,relative} from 'node:path';
import assert from 'node:assert/strict';
const files=dir=>readdirSync(dir,{withFileTypes:true}).flatMap(item=>item.isDirectory()?files(dir+'/'+item.name):[dir+'/'+item.name]);
const seen=new Set(),external=new Set();
function visit(file){
 file=resolve(file);if(seen.has(file))return;assert(existsSync(file),file);seen.add(file);
 if(!/\.(ts|css)$/.test(file))return;
 const source=readFileSync(file,'utf8');
 const paths=[...source.matchAll(/(?:from\s*|import\s*|new URL\(\s*)['"]([^'"]+)['"]/g)].map(m=>m[1]);
 for(const spec of paths){
  if(!spec.startsWith('.')){external.add(spec.startsWith('@')?spec.split('/').slice(0,2).join('/'):spec.split('/')[0]);continue;}
  const path=resolve(dirname(file),spec),next=['','.ts','.css','.json'].map(ext=>path+ext).find(existsSync);assert(next,'Missing '+spec+' from '+file);visit(next);
 }
}
visit('src/main.ts');
const orphan=files('src').filter(file=>!seen.has(resolve(file)));assert.deepEqual(orphan,[],'Unreachable application source files');
const pkg=JSON.parse(readFileSync('package.json','utf8'));
assert.deepEqual([...external].sort(),Object.keys(pkg.dependencies).sort(),'Every declared runtime dependency must be imported, and vice versa');
for(const path of ['src/studio','src/studio-entry.ts','src/style.css','src/ui/shell.ts','public/local'])assert(!existsSync(path),'Legacy artifact retained: '+path);
const result={scope:'Static import and worker-URL reachability, plus runtime manifest comparison; not unused CSS selector analysis',reachableSourceFiles:files('src').length,orphanSourceFiles:orphan,runtimePackages:[...external].sort(),runtimeDependenciesAllUsed:true,legacyGroupsAbsent:true};
mkdirSync('evidence',{recursive:true});writeFileSync('evidence/cleanup-checks.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
