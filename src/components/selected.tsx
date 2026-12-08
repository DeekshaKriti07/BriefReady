import {useEffect,useRef,useState} from 'react';
import './selected.css';
/* Scoped-CSS adaptation of supplied PillNav fill/rolling-face variant.
   Deliberately not an all-props copy: dot uses CSS easing, not the supplied spring solver. */
export function PillNavPreview(){
 const [active,setActive]=useState(location.pathname==='/workspace'?2:location.pathname==='/help'?3:0),[open,setOpen]=useState(false);const ref=useRef<HTMLElement>(null),toggle=useRef<HTMLButtonElement>(null);
 useEffect(()=>{const sync=()=>{setOpen(false);setActive(location.pathname==='/workspace'?2:location.pathname==='/help'?3:location.pathname==='/'?(location.hash==='#story'?1:0):-1);};window.addEventListener('briefready:route',sync);sync();return()=>window.removeEventListener('briefready:route',sync);},[]);
 useEffect(()=>{const mq=matchMedia('(max-width:680px)');const close=()=>setOpen(false);mq.addEventListener('change',close);return()=>mq.removeEventListener('change',close);},[]);
 const entries=[['Story','/'],['Process','/#story'],['Workspace','/workspace'],['Help','/help']];
 useEffect(()=>{const down=(e:PointerEvent)=>{if(!ref.current?.contains(e.target as Node))setOpen(false);};const key=(e:KeyboardEvent)=>{if(e.key==='Escape'&&open){setOpen(false);toggle.current?.focus();}};document.addEventListener('pointerdown',down);document.addEventListener('keydown',key);return()=>{document.removeEventListener('pointerdown',down);document.removeEventListener('keydown',key);};},[open]);
 return <nav className="br-pill-nav" ref={ref} aria-label="Main navigation"><a className="br-logo" href="/" data-site-link aria-label="BriefReady overview"><span aria-hidden="true">[∕]</span><span className="brand-word">BriefReady</span></a><button className="br-nav-toggle" ref={toggle} aria-expanded={open} aria-controls="selected-pill-links" onClick={()=>setOpen(!open)}>{open?'Close ×':'Menu ＋'}</button><ul id="selected-pill-links" className={open?'is-open':''}>{entries.map(([label,href],i)=><li key={href}><a href={href} data-site-link aria-current={active===i?'location':undefined} onClick={()=>{setActive(i);setOpen(false);}}><span className="br-nav-fill" aria-hidden="true"/><span className="br-nav-face">{label}</span><span className="br-nav-alt" aria-hidden="true">{label}</span>{active===i&&<span className="br-nav-dot" aria-hidden="true"/>}</a></li>)}</ul></nav>;
}

// The supplied SpecularButton rounded-box / perimeter / two-lobe fragment shader.
// Local wrapper replaces Tailwind classes. Scheduling is adapted and reduced motion
// draws one static edge; no external renderer or dependency is used.
const VERTEX=`#version 300 es
in vec2 aPosition;
void main(){gl_Position=vec4(aPosition,0.0,1.0);}`;
const FRAGMENT=`#version 300 es
precision highp float;
uniform vec2 uCenter;
uniform vec2 uHalf;
uniform float uRadius;
uniform float uPx;
uniform float uSpot;
uniform vec2 uEntry;
uniform vec3 uLineColor;
uniform vec3 uBaseColor;
uniform float uIntensity;
uniform vec2 uWindow;
uniform float uThickness;
uniform float uGlow;
out vec4 outColor;
float roundedBox(vec2 p, vec2 b, float r) {
 vec2 q = abs(p) - b + r;
 return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
float loopPosition(vec2 p, vec2 b, float r) {
 vec2 inner = b - r;
 float arc = 1.5707963 * r;
 float quarter = inner.x + inner.y + arc;
 vec2 a = abs(p);
 vec2 q = a - inner;
 float s = q.x > 0.0 && q.y > 0.0
  ? inner.y + atan(q.y, q.x) * r
  : (q.x > q.y ? min(a.y, inner.y) : inner.y + arc + inner.x - min(a.x, inner.x));
 if (p.x < 0.0) s = p.y >= 0.0 ? 2.0 * quarter - s : 2.0 * quarter + s;
 else if (p.y < 0.0) s = 4.0 * quarter - s;
 return s / max(4.0 * quarter, 0.0001);
}
float lobe(float position, float center) {
 float gap = abs(fract(position - center + 0.5) - 0.5);
 return 1.0 - smoothstep(uWindow.x, uWindow.x + uWindow.y, gap);
}
void main() {
 vec2 p = gl_FragCoord.xy - uCenter;
 float d = roundedBox(p, uHalf, uRadius);
 float position = loopPosition(p, uHalf, uRadius);
 float key = lobe(position, uSpot);
 float back = lobe(position, uSpot + 0.5);
 float streak = key + back * 0.45;
 float width = max(uThickness * uPx * mix(1.0, max(key, back), 0.6), 0.35);
 float band = smoothstep(-width - 0.6, -width + 0.6, d) * (1.0 - smoothstep(-0.6, 0.6, d));
 float hair = smoothstep(-uPx - 0.6, -uPx + 0.6, d) * (1.0 - smoothstep(-0.6, 0.6, d));
 float inside = 1.0 - smoothstep(-0.6, 0.6, d);
 vec2 pool = (p - uEntry) / (uHalf.y * vec2(1.6, 1.1));
 float glow = streak * 0.2 * exp(-abs(d + width * 0.5) / (5.0 * uPx)) + inside * 0.08 * exp(-dot(pool, pool));
 float light = clamp((band * streak + glow * uGlow) * uIntensity, 0.0, 1.0);
 vec4 base = vec4(uBaseColor, 1.0) * hair * 0.6;
 outColor = vec4(uLineColor, 1.0) * light + base * (1.0 - light);
}`;
function loopPosition(x:number,y:number,hx:number,hy:number,r:number){const ix=hx-r,iy=hy-r,arc=Math.PI/2*r,q=ix+iy+arc,ax=Math.abs(x),ay=Math.abs(y);let s=ax-ix>0&&ay-iy>0?iy+Math.atan2(ay-iy,ax-ix)*r:ax-ix>ay-iy?Math.min(ay,iy):iy+arc+ix-Math.min(ax,ix);if(x<0)s=y>=0?2*q-s:2*q+s;else if(y<0)s=4*q-s;return ((s/(4*q))%1+1)%1;}
export function SpecularButtonPreview({disabled=false,href='/start',label='Get Started'}:{disabled?:boolean;href?:string;label?:string}){
 const button=useRef<HTMLAnchorElement>(null),canvas=useRef<HTMLCanvasElement>(null);const [state,setState]=useState('CSS edge fallback');
 useEffect(()=>{const b=button.current!,c=canvas.current!,gl=c.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false});if(!gl)return;
 const compile=(type:number,source:string)=>{const s=gl.createShader(type)!;gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){gl.deleteShader(s);return null;}return s;};
 const v=compile(gl.VERTEX_SHADER,VERTEX),f=compile(gl.FRAGMENT_SHADER,FRAGMENT);if(!v||!f){if(v)gl.deleteShader(v);if(f)gl.deleteShader(f);return;}
 const program=gl.createProgram()!;gl.attachShader(program,v);gl.attachShader(program,f);gl.bindAttribLocation(program,0,'aPosition');gl.linkProgram(program);gl.deleteShader(v);gl.deleteShader(f);if(!gl.getProgramParameter(program,gl.LINK_STATUS)){gl.deleteProgram(program);return;}
 const buffer=gl.createBuffer(),vao=gl.createVertexArray();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
 const names=['uCenter','uHalf','uRadius','uPx','uSpot','uEntry','uLineColor','uBaseColor','uIntensity','uWindow','uThickness','uGlow'] as const;const u=Object.fromEntries(names.map(n=>[n,gl.getUniformLocation(program,n)])) as Record<(typeof names)[number],WebGLUniformLocation|null>;
 let raf=0,visible=true,alive=true,spot=.36,target=.36,level=.3,w=1,h=1,dpr=1,near=0;const mq=matchMedia('(prefers-reduced-motion: reduce)'),fine=matchMedia('(hover:hover) and (pointer:fine)');
 const draw=()=>{raf=0;if(!visible||!alive)return;const reduced=mq.matches;let diff=target-spot;diff-=Math.round(diff);spot+=reduced?0:diff*.17;level+=(near-level)*.17;gl.viewport(0,0,c.width,c.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.useProgram(program);gl.bindVertexArray(vao);gl.uniform2f(u.uCenter,(24+w/2)*dpr,(24+h/2)*dpr);gl.uniform2f(u.uHalf,w/2*dpr,h/2*dpr);gl.uniform1f(u.uRadius,Math.min(18,w/2,h/2)*dpr);gl.uniform1f(u.uPx,dpr);gl.uniform1f(u.uSpot,spot);gl.uniform2f(u.uEntry,-w*.3*dpr,h*.3*dpr);gl.uniform3f(u.uLineColor,238/255,191/255,166/255);gl.uniform3f(u.uBaseColor,217/255,178/255,187/255);gl.uniform1f(u.uIntensity,disabled?.2:reduced?.35:.35+.5*level);gl.uniform2f(u.uWindow,10/360,34/360+.0001);gl.uniform1f(u.uThickness,1.2);gl.uniform1f(u.uGlow,.4);gl.drawArrays(gl.TRIANGLES,0,3);if(!reduced&&(Math.abs(diff)>.0002||Math.abs(near-level)>.002))raf=requestAnimationFrame(draw);};
 const wake=()=>{if(!raf&&visible&&alive)raf=requestAnimationFrame(draw);};const measure=()=>{w=b.offsetWidth;h=b.offsetHeight;dpr=Math.min(devicePixelRatio||1,2);c.width=Math.round((w+48)*dpr);c.height=Math.round((h+48)*dpr);wake();};
 const move=(e:PointerEvent)=>{if(disabled||mq.matches||!fine.matches||e.pointerType==='touch')return;const r=b.getBoundingClientRect();const x=e.clientX-r.left-r.width/2,y=r.top+r.height/2-e.clientY;const distance=Math.hypot(Math.max(Math.abs(x)-w/2,0),Math.max(Math.abs(y)-h/2,0));near=Math.max(0,1-distance/180);target=near?loopPosition(x,y,w/2,h/2,Math.min(18,h/2)):.36;wake();};const leave=()=>{near=0;target=.36;wake();};const ro=new ResizeObserver(measure);ro.observe(b);const io=new IntersectionObserver(es=>{visible=es.some(e=>e.isIntersecting);if(visible)wake();else{cancelAnimationFrame(raf);raf=0;}});io.observe(b);window.addEventListener('pointermove',move,{passive:true});document.documentElement.addEventListener('pointerleave',leave);mq.addEventListener('change',leave);setState('WebGL shader active');measure();
 const lost=(e:Event)=>{e.preventDefault();cancelAnimationFrame(raf);raf=0;setState('CSS edge fallback');};c.addEventListener('webglcontextlost',lost);
 return()=>{alive=false;cancelAnimationFrame(raf);ro.disconnect();io.disconnect();window.removeEventListener('pointermove',move);document.documentElement.removeEventListener('pointerleave',leave);mq.removeEventListener('change',leave);c.removeEventListener('webglcontextlost',lost);gl.deleteBuffer(buffer);gl.deleteVertexArray(vao);gl.deleteProgram(program);};
 },[disabled]);
 return <a aria-label={disabled?'Unavailable':label} ref={button} className="br-specular" href={disabled?undefined:href} data-site-link="" aria-disabled={disabled||undefined} tabIndex={disabled?-1:undefined} data-renderer={state} onClick={event=>{if(disabled)event.preventDefault();}}><canvas ref={canvas} aria-hidden="true"/><span>{disabled?'Unavailable':label} <span aria-hidden="true">↗</span></span></a>;
}
