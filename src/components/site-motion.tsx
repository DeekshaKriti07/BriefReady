import {mountPixelTrail} from '../ui/pixel-trail.js';
import '../ui/pixel-trail.css';
import {createRoot} from 'react-dom/client';
import {ParticleType} from './ParticleType';
import {mountHeadingMotion} from './heading-motion';

/** Fullscreen automatic opening; no replay/skip/play controls. */
export function mountSiteMotion():()=>void{
 let paused=false,stopTrail:(()=>void)|undefined,headings:ReturnType<typeof mountHeadingMotion>|undefined,disposed=false;
 document.body.dataset.opening=location.pathname==='/'&&!location.hash?'true':'false';
 const motion=matchMedia('(prefers-reduced-motion: reduce)');const app=document.getElementById('app')!;
 const buttons=Array.from(document.querySelectorAll<HTMLButtonElement>('[data-motion-toggle]'));
 const render=()=>{const reduced=motion.matches;document.documentElement.dataset.appMotion=reduced||paused?'paused':'running';if(reduced||paused){stopTrail?.();stopTrail=undefined;}else if(!stopTrail)stopTrail=mountPixelTrail();headings?.refresh();for(const button of buttons){button.disabled=reduced;button.setAttribute('aria-pressed',String(paused||reduced));button.textContent=reduced?'Reduced motion on':paused?'Resume site motion':'Pause site motion';}window.dispatchEvent(new Event('briefready:motion'));};
 const route=()=>headings?.refresh();const toggle=()=>{paused=!paused;render();};for(const b of buttons)b.addEventListener('click',toggle);motion.addEventListener('change',render);window.addEventListener('briefready:route',route);
 let openingCleanup=()=>{};const beginHeadings=()=>{if(disposed)return;headings=mountHeadingMotion(app,()=>paused);render();};
 if(location.pathname==='/'&&!location.hash){
  const overlay=document.createElement('div');overlay.className='intro-screen';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label','BriefReady opening');overlay.tabIndex=-1;
  const host=document.createElement('div');host.className='intro-canvas-host';const header=document.createElement('div');header.className='intro-header';const mark=document.createElement('span');mark.className='intro-logo';mark.textContent='[∕]';const title=document.createElement('span');title.textContent='BRIEFREADY / A CLEARER BEGINNING';header.append(mark,title);
  const caption=document.createElement('p');caption.className='intro-caption';caption.textContent='Keep the words. Question the assumptions.';const footer=document.createElement('div');footer.className='intro-footer';const first=document.createElement('span');first.textContent='FROM REQUEST TO UNDERSTANDING';const last=document.createElement('span');last.textContent='LOCAL RULES / HUMAN REVIEW';footer.append(first,last);overlay.append(host,header,caption,footer);
  const root=createRoot(host);let finished=false,timer=0,fadeTimer=0;const previous=document.body.style.overflow;const prior=app.inert;app.inert=true;document.body.style.overflow='hidden';document.body.append(overlay);root.render(<ParticleType/>);overlay.focus({preventScroll:true});
  const finish=()=>{if(finished)return;finished=true;clearTimeout(timer);overlay.classList.add('leaving');document.removeEventListener('keydown',escape);fadeTimer=window.setTimeout(()=>{root.unmount();overlay.remove();app.inert=prior;document.body.style.overflow=previous;document.body.dataset.opening='false';const heading=document.getElementById('hero-title');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}window.dispatchEvent(new Event('briefready:opening-end'));beginHeadings();},motion.matches?0:310);};
  const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();finish();}};document.addEventListener('keydown',escape);timer=window.setTimeout(finish,motion.matches?400:4450);
  openingCleanup=()=>{clearTimeout(timer);clearTimeout(fadeTimer);document.removeEventListener('keydown',escape);if(overlay.isConnected){root.unmount();overlay.remove();app.inert=prior;document.body.style.overflow=previous;}};
 }else beginHeadings();
 render();document.body.dataset.siteMotionReady='true';
 return()=>{disposed=true;openingCleanup();motion.removeEventListener('change',render);window.removeEventListener('briefready:route',route);for(const b of buttons)b.removeEventListener('click',toggle);stopTrail?.();headings?.destroy();delete document.body.dataset.siteMotionReady;};
}
