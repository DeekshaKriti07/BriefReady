import {useEffect,useRef} from 'react';
import {createParticleType} from './particle-type-engine?galaxy';
import type {ParticleTypeHandle,ParticleTypeOptions} from './particle-type-api';
import './particle-type.css';

export const PARTICLE_TYPE:Omit<ParticleTypeOptions,'text'>={
 particleSize:1.3,density:2,color:'#3b354b',highlightColor:'#d9b2bb',highlightMode:'gradient',
 shape:'circle',intro:'spiral',scatter:300,gatherDuration:3000,stagger:900,
 clickBurst:true,burstStrength:2,pointerRepel:36,repelRadius:170,idleDrift:1.6,
 trigger:'mount',fontSize:'clamp(3rem, 13cqw, 9rem)',fontWeight:700,fontFamily:'inherit',glow:false,
};
export function ParticleType({text='BriefReady',paused=false}:{text?:string;paused?:boolean}){
 const box=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null),handle=useRef<ParticleTypeHandle|null>(null);
 useEffect(()=>{
  const host=box.current,surface=canvas.current;if(!host||!surface)return;
  let instance:ParticleTypeHandle|null=null,dead=false;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const rebuild=()=>{
   instance?.destroy();host.dataset.sampled='false';
   const reduced=motion.matches||paused;
   // Preserve the supplied engine; its IntersectionObserver pauses off-screen rendering.
   instance=createParticleType(host,surface,{...PARTICLE_TYPE,text},{reducedMotion:reduced,onSample:()=>{
    if(dead||!instance)return;const stats=instance.stats();host.dataset.particles=String(stats.particles);
    host.dataset.sampled=String(stats.particles>0);host.dataset.reduced=String(reduced);
   }});handle.current=instance;
  };
  motion.addEventListener('change',rebuild);rebuild();
  return()=>{dead=true;instance?.destroy();handle.current=null;motion.removeEventListener('change',rebuild);};
 },[text,paused]);
 return <div ref={box} className="particle-type" data-sampled="false">
  <canvas ref={canvas} className="particle-type-canvas" aria-hidden="true"/>
  <span className="particle-type-fallback" aria-hidden="true">{text}</span>
  <span className="sr-only">{text}</span>
 </div>;
}
