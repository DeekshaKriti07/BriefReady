import {defineConfig} from 'vite';
import {copyFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const csp="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'";
const headers={'Content-Security-Policy':csp,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=()'};
export default defineConfig({
 base:'/',
 server:{host:'0.0.0.0',port:5173,strictPort:true,allowedHosts:['.e2b.app','localhost'],hmr:false,headers},
 preview:{host:'0.0.0.0',port:4173,strictPort:true,allowedHosts:['.e2b.app','localhost'],headers},
 build:{target:'es2022'},
 plugins:[{name:'judging-artifact',writeBundle(options,bundle){
  const dir=options.dir??'dist';copyFileSync(resolve(dir,'index.html'),resolve(dir,'404.html'));
  mkdirSync('evidence',{recursive:true});
  writeFileSync('evidence/build-modules.json',JSON.stringify({target:'judging',modules:Object.values(bundle).flatMap(item=>item.type==='chunk'?Object.keys(item.modules):[])},null,2)+'\n');
 }}],
});
