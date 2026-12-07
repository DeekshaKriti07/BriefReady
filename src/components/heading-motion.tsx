import {createElement,type ReactNode} from 'react';
import TextEngine from 'spring-text-engine';
import {createRoot,type Root} from 'react-dom/client';
export const BOUNCE_UP={letterOut:{opacity:0,y:30},letterIn:{opacity:1,y:0},letterConfig:{tension:420,friction:12},letterStagger:28} as const;
export const WIPE_DOWN={lineOut:{y:'-110%'},lineIn:{y:'0%'},lineConfig:{tension:210,friction:26},lineStagger:90} as const;
export function headingText(element:Node):string{const read=(node:Node):string=>node.nodeType===Node.TEXT_NODE?node.textContent??'':node.nodeName==='BR'?' ':Array.from(node.childNodes).map(read).join('');return read(element).replace(/\s+/g,' ').trim();}
interface MountedHeading{root:Root;host:HTMLSpanElement;original:DocumentFragment;label:string|null}
/** Selected site motion hierarchy. All animated text uses spring-text-engine. */
export function mountHeadingMotion(scope:HTMLElement,paused:()=>boolean):{refresh:()=>void;destroy:()=>void}{
 const records=new Map<HTMLElement,MountedHeading>(),played=new WeakSet<HTMLElement>();const motion=matchMedia('(prefers-reduced-motion: reduce)');let stopped=false,queued=false;
 const dispose=(heading:HTMLElement,record:MountedHeading,restore:boolean)=>{const owns=heading.contains(record.host);record.root.unmount();if(restore&&owns){heading.replaceChildren(record.original);if(record.label===null)heading.removeAttribute('aria-label');else heading.setAttribute('aria-label',record.label);}heading.removeAttribute('data-heading-effect');records.delete(heading);};
 const refresh=()=>{queued=false;if(stopped)return;const disabled=motion.matches||paused();for(const [heading,record] of records)if(disabled||!scope.contains(heading)||!heading.contains(record.host))dispose(heading,record,scope.contains(heading));if(disabled)return;
 for(const heading of scope.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,h6')){if(records.has(heading)||played.has(heading)||heading.hasAttribute('data-react-heading'))continue;
 const effect=heading.dataset.motion??(heading.matches('h1,h2')?'wipe':'static');if(effect==='static'||heading.closest('[hidden]')||heading.closest('#workspace-content,dialog'))continue;
 const text=headingText(heading);if(!text||heading.querySelector('a,button,input,select,textarea,[contenteditable=true]'))continue;
 const convert=(node:Node,index:number):ReactNode=>node.nodeType===Node.TEXT_NODE?node.textContent:node.nodeName==='BR'?' ':createElement(node.nodeName==='EM'?'em':'span',{key:index},...Array.from(node.childNodes).map(convert));const content=Array.from(heading.childNodes).map(convert);
 const original=document.createDocumentFragment();while(heading.firstChild)original.append(heading.firstChild);const host=document.createElement('span');host.className='heading-motion-host';host.dataset.headingAnimation='';host.setAttribute('aria-hidden','true');const label=heading.getAttribute('aria-label');heading.setAttribute('aria-label',label??text);heading.dataset.headingEffect=effect;heading.append(host);const root=createRoot(host);records.set(heading,{root,host,original,label});played.add(heading);
 root.render(effect==='bounce'?<TextEngine tag="span" mode="once" {...BOUNCE_UP} className="heading-spring" style={{justifyContent:heading.dataset.align==='center'?'center':'flex-start'}}>{content}</TextEngine>:<TextEngine tag="span" mode="once" overflow {...WIPE_DOWN} className="heading-spring" style={{justifyContent:heading.dataset.align==='center'?'center':'flex-start'}}>{content}</TextEngine>);
 }};
 const schedule=()=>{if(!queued&&!stopped){queued=true;queueMicrotask(refresh);}};const observer=new MutationObserver(changes=>{if(changes.some(change=>!(change.target instanceof Element?change.target:change.target.parentElement)?.closest('[data-heading-animation]')))schedule();});observer.observe(scope,{childList:true,subtree:true,characterData:true});motion.addEventListener('change',schedule);refresh();return{refresh:schedule,destroy:()=>{if(stopped)return;stopped=true;observer.disconnect();motion.removeEventListener('change',schedule);for(const [heading,record] of records)dispose(heading,record,true);}};
}
