import {useEffect,type RefObject} from 'react';
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
/** One bounded scene loop: no layout reads per frame, sleeps offscreen/hidden,
 * responds to the site pause + system preference, cleans up all observers.
 * This is original SVG motion, not a Three.js implementation. */
export function useCinematicScene(ref:RefObject<HTMLDivElement|null>){
 useEffect(()=>{const host=ref.current;if(!host)return;const media=matchMedia('(prefers-reduced-motion: reduce)'),fine=matchMedia('(hover:hover) and (pointer:fine)');
 let frame=0,visible=false,dead=false,last=0,time=0,px=0,py=0,x=0,y=0,scroll=0,rect=host.getBoundingClientRect(),reveal=0;
 const object=host.querySelector<HTMLElement>('.cinema-camera');const paper=host.querySelector<SVGGElement>('[data-scene-paper]'),seal=host.querySelector<SVGGElement>('[data-scene-seal]'),back=host.querySelector<SVGGElement>('[data-scene-back]'),front=host.querySelector<SVGGElement>('[data-scene-front]'),ring=host.querySelector<SVGCircleElement>('[data-scene-ring]');
 const allowed=()=>!dead&&visible&&!document.hidden&&!media.matches&&document.documentElement.dataset.appMotion!=='paused'&&document.body.dataset.opening!=='true'&&document.body.dataset.route==='story';
 const neutral=()=>{object?.style.removeProperty('transform');paper?.setAttribute('transform','translate(258 312) rotate(-12 220 150)');seal?.setAttribute('transform','translate(738 380) rotate(9)');back?.removeAttribute('transform');front?.removeAttribute('transform');if(ring)ring.style.strokeDashoffset='0';host.dataset.sceneState='static';};
 const stop=()=>{cancelAnimationFrame(frame);frame=0;last=0;};
 const draw=(now:number)=>{frame=0;if(!allowed())return;const dt=last?Math.min((now-last)/1000,.05):0;last=now;time+=dt;reveal=Math.min(1,reveal+dt/1.8);const enter=1-Math.pow(1-reveal,3);x+=(px-x)*.055;y+=(py-y)*.055;
 if(object)object.style.transform=`perspective(1200px) translate3d(${x*10}px,${y*7-scroll*70+(1-enter)*55}px,0) rotateX(${-y*3}deg) rotateY(${x*4}deg) rotateZ(${Math.sin(time*.28)*.7-scroll*5}deg) scale(${1.02-scroll*.06})`;
 paper?.setAttribute('transform',`translate(${258+Math.sin(time*.42)*5+x*5} ${312+Math.sin(time*.65)*9+y*4+(1-enter)*45}) rotate(${-12+Math.sin(time*.3)*1.3} 220 150)`);
 back?.setAttribute('transform',`translate(${Math.sin(time*.31)*5} ${Math.cos(time*.4)*6}) rotate(${Math.sin(time*.24)*1.1} 516 420)`);
 front?.setAttribute('transform',`translate(${Math.sin(time*.31+1.5)*4} ${Math.sin(time*.4)*5}) rotate(${-Math.sin(time*.24)*.8} 516 420)`);
 seal?.setAttribute('transform',`translate(${738+x*10} ${380+Math.sin(time*.8)*12+y*9}) rotate(${9+Math.sin(time*.5)*5})`);
 if(ring)ring.style.strokeDashoffset=String(-time*8);
 host.dataset.sceneState='running';frame=requestAnimationFrame(draw);
 };
 const wake=()=>{if(allowed()){if(!frame){last=0;frame=requestAnimationFrame(draw);}}else{stop();if(media.matches||document.documentElement.dataset.appMotion==='paused')neutral();else host.dataset.sceneState='sleeping';}};
 const measure=()=>{rect=host.getBoundingClientRect();scroll=clamp(-rect.top/Math.max(rect.height,1),0,1);wake();};
 const move=(event:PointerEvent)=>{if(!fine.matches||event.pointerType==='touch')return;px=clamp((event.clientX-rect.left)/Math.max(rect.width,1)*2-1,-1,1);py=clamp((event.clientY-rect.top)/Math.max(rect.height,1)*2-1,-1,1);};const leave=()=>{px=0;py=0;};
 const io=new IntersectionObserver(([entry])=>{visible=entry?.isIntersecting??false;measure();},{rootMargin:'30px'});io.observe(host);const ro=new ResizeObserver(measure);ro.observe(host);
 host.addEventListener('pointermove',move,{passive:true});host.addEventListener('pointerleave',leave);window.addEventListener('scroll',measure,{passive:true});window.addEventListener('resize',measure,{passive:true});window.addEventListener('briefready:motion',wake);window.addEventListener('briefready:opening-end',wake);window.addEventListener('briefready:route',measure);media.addEventListener('change',wake);document.addEventListener('visibilitychange',wake);neutral();measure();
 return()=>{dead=true;stop();io.disconnect();ro.disconnect();host.removeEventListener('pointermove',move);host.removeEventListener('pointerleave',leave);window.removeEventListener('scroll',measure);window.removeEventListener('resize',measure);window.removeEventListener('briefready:motion',wake);window.removeEventListener('briefready:opening-end',wake);window.removeEventListener('briefready:route',measure);media.removeEventListener('change',wake);document.removeEventListener('visibilitychange',wake);};
 },[ref]);
}
