import {defineConfig} from 'vite';
import {copyFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const csp="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self'; frame-src https: http:; object-src 'none'; base-uri 'none'; form-action 'none'";
const headers={'Content-Security-Policy':csp,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(self), geolocation=()'};
export default defineConfig({
 base:'/',
 server:{host:'0.0.0.0',port:5173,strictPort:true,allowedHosts:['.e2b.app','localhost'],hmr:false,headers},
 preview:{host:'0.0.0.0',port:4173,strictPort:true,allowedHosts:['.e2b.app','localhost'],headers},
 build:{
  target:'es2022',
  chunkSizeWarningLimit:550,
  rolldownOptions:{
   output:{
    manualChunks(id){
     if(id.includes('node_modules/@codemirror')||id.includes('node_modules/codemirror'))return 'vendor-codemirror';
     if(id.includes('node_modules/react')||id.includes('node_modules/react-dom')||id.includes('node_modules/@react-spring')||id.includes('node_modules/spring-text-engine'))return 'vendor-react';
     if(id.includes('node_modules/zod'))return 'vendor-zod';
     return undefined;
    },
   },
  },
 },
 plugins:[{name:'judging-artifact',writeBundle(options,bundle){
  const dir=options.dir??'dist';copyFileSync(resolve(dir,'index.html'),resolve(dir,'404.html'));
  mkdirSync('evidence',{recursive:true});
  writeFileSync('evidence/build-modules.json',JSON.stringify({target:'judging',modules:Object.values(bundle).flatMap(item=>item.type==='chunk'?Object.keys(item.modules):[])},null,2)+'\n');
 }}],
});
