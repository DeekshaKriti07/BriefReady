import {scanExamples,scanGeometry,scanHash} from './scanner-plan';
const vessel=`<svg viewBox="0 0 240 140" aria-hidden="true"><defs><linearGradient id="vessel" x2="1" y2="0"><stop stop-color="#657389"/><stop offset=".5" stop-color="#f1f5f9"/><stop offset="1" stop-color="#8696aa"/></linearGradient></defs><path fill="url(#vessel)" d="M60 20h30v18c0 12 15 15 15 31v50c0 15-60 15-60 0V69c0-16 15-19 15-31zM145 61h50v50c0 28-50 28-50 0z"/><path d="M195 70c38-5 37 45 0 40" fill="none" stroke="#b9c5d3" stroke-width="7"/></svg>`;
export function scannerShell():string{return `<div class="source-scanner" id="source-scanner" role="region" aria-label="Interactive illustrative reference to open-question comparison"><div class="scanner-legend"><span>SOURCE-LINKED QUESTIONS</span><span>TWO POSSIBLE WEBSITES</span></div><div class="scanner-belt" role="group" tabindex="0" aria-label="Drag or use left and right arrow keys to inspect the illustrative transformation"><div class="scanner-codes">${scanExamples.map((_,i)=>`<div class="source-code" data-scan-code="${i}"><span>READING / 0${i+1}</span><pre></pre><small>EXAMPLE ONLY\nNO ANSWER CONFIRMED</small></div>`).join('')}</div><div class="scanner-cards">${scanExamples.map((e,i)=>`<div class="scan-card scan-${e.id}" data-scan-card="${i}"><header><b>${e.name}</b><span>MENU　 ↗</span></header><span class="scan-kicker">${e.kind}</span><strong>${e.title.replace('\n','<br/>')}</strong><div class="scan-card-art">${i===1?vessel:i===0?'<div class="studio-arch"></div><div class="studio-block"></div>':'<span>“</span>'}</div><footer>${e.items.map(s=>`<span>${s}</span>`).join('')}</footer></div>`).join('')}</div><canvas class="scanner-fx" aria-hidden="true"></canvas></div><div class="scanner-line" aria-hidden="true"><i></i></div><div class="scanner-readout"><span>INTERPRETATION ≠ REQUIREMENT</span><b id="scanner-current">Which pages are needed?</b><span class="scanner-open">OPEN</span></div><div class="scanner-controls"><span>DRAG TO REVERSE THE READING <i>↔</i></span><div><button id="scanner-left" aria-label="Move reference left">←</button><button id="scanner-right" aria-label="Move reference right">→</button></div></div></div>`;}
export function mountSourceScanner():()=>void{
 const host=document.getElementById('source-scanner');if(!host)return()=>{};
 const belt=host.querySelector<HTMLElement>('.scanner-belt')!,canvas=host.querySelector<HTMLCanvasElement>('canvas')!,ctx=canvas.getContext('2d');if(!ctx)return()=>{};
 const cards=Array.from(host.querySelectorAll<HTMLElement>('.scan-card')),codes=Array.from(host.querySelectorAll<HTMLElement>('.source-code'));
 codes.forEach((c,i)=>{const e=scanExamples[i]!;c.querySelector('pre')!.textContent=`<source id="S01">\n  A website like this.\n  Keep it simple.\n</source>\n\n<possible-reading>\n  ${e.detail}\n</possible-reading>\n\n<question source="S01">\n  ${e.question}\n</question>\n\n<decision status="OPEN">\n  Awaiting confirmation.\n</decision>\n\n${e.source}`;});
 let w=1,h=1,cw=1,gap=1,dpr=1,off=0,velocity=0,hover=0,hoverGoal=0,raf=0,last=0,disposed=false,drag=false,px=0,pt=0,time=0,initial=true;
 const preference=matchMedia('(prefers-reduced-motion: reduce)');
 const active=()=>Boolean((document.getElementById('interpretation-example') as HTMLDetailsElement)?.open)&&!document.hidden;
 const paused=()=>preference.matches||document.body.dataset.worldPaused==='true';
 const layout=()=>{const r=belt.getBoundingClientRect();w=r.width;h=r.height;cw=cards[0]!.getBoundingClientRect().width;gap=Math.max(20,w*.055);dpr=Math.min(devicePixelRatio,1.5);canvas.width=Math.max(1,Math.round(w*dpr));canvas.height=Math.max(1,Math.round(h*dpr));ctx.setTransform(dpr,0,0,dpr,0,0);if(initial&&cw>1){off=w*.5-cw*.64;initial=false;}paint(0);};
 function paint(dt:number):void{
  if(w<2||cw<2)return;ctx!.clearRect(0,0,w,h);const line=w*.5,top=cards[0]!.offsetTop,ch=cards[0]!.offsetHeight;let crossing=-1;
  for(let i=0;i<cards.length;i++){
   const x=scanGeometry(off,i,cw,gap),cut=Math.max(0,Math.min(cw,line-x)),card=cards[i]!,code=codes[i]!;
   card.style.transform=code.style.transform=`translate3d(${x}px,0,0)`;card.style.clipPath=`inset(0 0 0 ${cut}px)`;card.style.maskImage=`linear-gradient(90deg,transparent ${cut}px,#000 ${cut+20}px)`;code.style.clipPath=`inset(0 ${cw-cut}px 0 0)`;code.style.opacity=cut?'1':'0';
   if(cut<=0||cut>=cw)continue;crossing=i;
   const reach=Math.min(cw*.31,155),right=Math.min(x+cw,line+reach),g=ctx!.createLinearGradient(line,0,line+reach,0);g.addColorStop(0,'rgba(224,235,246,.20)');g.addColorStop(1,'rgba(185,197,211,0)');ctx!.fillStyle=g;ctx!.fillRect(line,top,Math.max(0,right-line),ch);
   const step=w<650?5:4;
   for(let gx=Math.floor(cut/step);gx*step<=Math.min(cw,cut+reach);gx++){
    const sx=x+gx*step,dist=Math.max(0,sx-line),p=Math.pow(Math.max(0,1-dist/reach),1.8);
    for(let gy=-3;gy<ch/step+3;gy++){
     const outside=gy<0||gy*step>ch,hash=scanHash(gx,gy,i+1);if(hash>p*(outside?.10:.86))continue;
     if(!paused()&&scanHash(gx,gy,Math.floor(time*7)+23)<.16)continue;
     const q=scanHash(gy,gx,i+19),size=.8+q*1.7;ctx!.fillStyle=dist<7?'#f1f5f9':q>.65?'#d1dce7':'#91a3ba';ctx!.globalAlpha=outside?.35:.4+q*.6;
     ctx!.fillRect(sx+(q-.5)*2,top+gy*step+(hash-.5)*2,size,size);
    }
   }
  }
  ctx!.globalAlpha=1;
  if(crossing>=0){const e=scanExamples[crossing]!;const current=document.getElementById('scanner-current')!;if(current.textContent!==e.question)current.textContent=e.question;host!.dataset.reading=e.id;}
  host!.dataset.offset=off.toFixed(1);host!.dataset.moving=String(dt>0);host!.dataset.reverse=String(velocity>0);
 }
 const tick=(now:number)=>{raf=0;if(disposed||!active())return;const dt=last?Math.min(.05,(now-last)/1000):.016;last=now;if(!paused()){time+=dt;hover+=(hoverGoal-hover)*(1-Math.exp(-4*dt));if(!drag){const target=-w*.045*(1-.72*hover);velocity+=(target-velocity)*(1-Math.exp(-2.4*dt));off+=velocity*dt;}}paint(dt);if(!paused())raf=requestAnimationFrame(tick);};
 const wake=()=>{cancelAnimationFrame(raf);raf=0;last=0;if(active()){paint(0);if(!paused())raf=requestAnimationFrame(tick);}};
 const down=(e:PointerEvent)=>{if(e.button!==0)return;e.stopPropagation();drag=true;px=e.clientX;pt=performance.now();belt.setPointerCapture(e.pointerId);belt.classList.add('is-dragging');};
 const move=(e:PointerEvent)=>{if(!drag)return;e.preventDefault();e.stopPropagation();const now=performance.now(),dx=e.clientX-px;off+=dx;velocity=dx/Math.max(.008,(now-pt)/1000)*.75+velocity*.25;px=e.clientX;pt=now;paint(0);};
 const up=(e:PointerEvent)=>{drag=false;belt.classList.remove('is-dragging');if(belt.hasPointerCapture(e.pointerId))belt.releasePointerCapture(e.pointerId);};
 const key=(e:KeyboardEvent)=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();e.stopPropagation();off+=(e.key==='ArrowLeft'?-1:1)*cw*.18;paint(0);}};
 const wheel=(e:WheelEvent)=>{if(Math.abs(e.deltaX)<=Math.abs(e.deltaY))return;e.preventDefault();e.stopPropagation();if(paused()){off-=e.deltaX;paint(0);}else{velocity-=e.deltaX*4;wake();}};
 const left=()=>{off-=cw*.24;paint(0);},right=()=>{off+=cw*.24;paint(0);},enter=()=>{hoverGoal=1;},leave=()=>{hoverGoal=0;};
 belt.addEventListener('wheel',wheel,{passive:false});belt.addEventListener('pointerdown',down);belt.addEventListener('pointermove',move);belt.addEventListener('pointerup',up);belt.addEventListener('pointercancel',up);belt.addEventListener('keydown',key);belt.addEventListener('pointerenter',enter);belt.addEventListener('pointerleave',leave);document.getElementById('scanner-left')!.addEventListener('click',left);document.getElementById('scanner-right')!.addEventListener('click',right);
 const observer=new ResizeObserver(layout);observer.observe(belt);window.addEventListener('briefready:chapter',wake);document.addEventListener('visibilitychange',wake);preference.addEventListener('change',wake);layout();wake();
 return()=>{disposed=true;cancelAnimationFrame(raf);observer.disconnect();belt.removeEventListener('wheel',wheel);belt.removeEventListener('pointerdown',down);belt.removeEventListener('pointermove',move);belt.removeEventListener('pointerup',up);belt.removeEventListener('pointercancel',up);belt.removeEventListener('keydown',key);belt.removeEventListener('pointerenter',enter);belt.removeEventListener('pointerleave',leave);document.getElementById('scanner-left')?.removeEventListener('click',left);document.getElementById('scanner-right')?.removeEventListener('click',right);window.removeEventListener('briefready:chapter',wake);document.removeEventListener('visibilitychange',wake);preference.removeEventListener('change',wake);};
}
