import {useEffect,useRef,useState,type ElementType} from 'react';
import TextEngine from 'spring-text-engine';
import {BOUNCE_UP,WIPE_DOWN} from './heading-motion';
export type HeadingLine=string|{text:string;editorial:true};
/** React owns the heading throughout its life. No external DOM replacement.
 * Each explicit line uses the supplied engine/settings, never CSS text motion. */
export function MotionHeading({as:Tag='h2',id,lines,effect='wipe',center=false}:{as?:ElementType;id:string;lines:HeadingLine[];effect?:'wipe'|'bounce';center?:boolean}){
 const read=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches&&document.documentElement.dataset.appMotion!=='paused'&&document.body.dataset.opening!=='true';
 const [enabled,setEnabled]=useState(read);const played=useRef(false);
 useEffect(()=>{const mq=matchMedia('(prefers-reduced-motion: reduce)');const update=()=>setEnabled(read());mq.addEventListener('change',update);window.addEventListener('briefready:motion',update);window.addEventListener('briefready:opening-end',update);update();return()=>{mq.removeEventListener('change',update);window.removeEventListener('briefready:motion',update);window.removeEventListener('briefready:opening-end',update);};},[]);
 const label=lines.map(line=>typeof line==='string'?line:line.text).join(' ');
 const animate=enabled&&!played.current;
 return <Tag id={id} className="cinematic-heading" data-react-heading="" data-text-effect={effect} aria-label={label}>{lines.map((line,index)=>{const text=typeof line==='string'?line:line.text;const editorial=typeof line!=='string';return <span className={`cinematic-heading-line${editorial?' editorial-line':''}`} key={index} aria-hidden="true">{animate?<TextEngine tag="span" mode="once" overflow {...(effect==='wipe'?WIPE_DOWN:BOUNCE_UP)} delayIn={index*90} className="cinematic-line-engine" style={{justifyContent:center?'center':'flex-start'}} onTextFullyPlayed={type=>{if(type==='in'&&index===lines.length-1)played.current=true;}}>{text}</TextEngine>:<span>{text}</span>}</span>;})}</Tag>;
}
