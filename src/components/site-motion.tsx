import {mountPixelTrail} from '../ui/pixel-trail.js';
import '../ui/pixel-trail.css';
import {createRoot} from 'react-dom/client';
import {ParticleType} from './ParticleType';
import {mountHeadingMotion} from './heading-motion';
import './site-motion.css';

export function mountSiteMotion():()=>void{
 const host=document.getElementById('particle-headline');if(!host)return()=>{};
 let stopTrail:(()=>void)|undefined;let paused=false;const root=createRoot(host),motion=matchMedia('(prefers-reduced-motion: reduce)');
 const headings=mountHeadingMotion(document.getElementById('app')!,()=>paused);
 const buttons=Array.from(document.querySelectorAll<HTMLButtonElement>('[data-motion-toggle]'));
 const render=()=>{
  const reduced=motion.matches;document.documentElement.dataset.appMotion=reduced||paused?'paused':'running';
  if(reduced||paused){stopTrail?.();stopTrail=undefined;}else if(!stopTrail)stopTrail=mountPixelTrail();
  root.render(<ParticleType paused={paused}/>);headings.refresh();
  for(const button of buttons){button.disabled=reduced;button.setAttribute('aria-pressed',String(paused||reduced));button.textContent=reduced?'Reduced motion on':paused?'Resume animations':'Pause animations';}
 };
 const toggle=()=>{paused=!paused;render();};for(const button of buttons)button.addEventListener('click',toggle);
 motion.addEventListener('change',render);render();document.body.dataset.siteMotionReady='true';
 return()=>{motion.removeEventListener('change',render);for(const button of buttons)button.removeEventListener('click',toggle);stopTrail?.();headings.destroy();root.unmount();delete document.body.dataset.siteMotionReady;delete document.documentElement.dataset.appMotion;};
}
