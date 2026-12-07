import {afterEach,describe,it,expect,vi} from 'vitest';
import {createParticleType} from '../../src/components/particle-type-engine?galaxy';
import {PARTICLE_TYPE} from '../../src/components/ParticleType';
import {BOUNCE_UP,WIPE_DOWN} from '../../src/components/heading-motion';
import {faqItems} from '../../src/ui/marketing';

function fixture({reduced=false,fonts=Promise.resolve()}={}){
 const frames=new Map<number,FrameRequestCallback>();let id=0;
 const request=vi.fn((fn:FrameRequestCallback)=>{frames.set(++id,fn);return id;});const cancel=vi.fn((key:number)=>frames.delete(key));
 const ctx={fillStyle:'' as string|CanvasGradient,strokeStyle:'' as string|CanvasGradient,globalAlpha:1,shadowColor:'',shadowBlur:0,lineWidth:1,lineCap:'',font:'',textAlign:'',textBaseline:'',clearRect:vi.fn(),setTransform:vi.fn(),fillRect:vi.fn(),fillText:vi.fn(),beginPath:vi.fn(),moveTo:vi.fn(),lineTo:vi.fn(),rect:vi.fn(),arc:vi.fn(),fill:vi.fn(),stroke:vi.fn(),drawImage:vi.fn(),createLinearGradient:vi.fn(()=>({addColorStop:vi.fn()})),measureText:vi.fn(()=>({width:80,actualBoundingBoxLeft:0,actualBoundingBoxRight:80,actualBoundingBoxAscent:30,actualBoundingBoxDescent:10})),getImageData:vi.fn((_x:number,_y:number,w:number,h:number)=>{const data=new Uint8ClampedArray(w*h*4);for(let i=0;i<data.length;i+=4){data[i]=100;data[i+1]=80;data[i+2]=160;data[i+3]=255;}return {data};})};
 class Fake extends EventTarget{width=0;height=0;style:Record<string,string>={};textContent='';getContext(){return ctx;}getBoundingClientRect(){return {width:984,height:484,left:0,top:0};}appendChild(){}remove(){}}
 class Media extends EventTarget{matches=reduced;set(value:boolean){this.matches=value;this.dispatchEvent(Object.assign(new Event('change'),{matches:value}));}}
 const media=new Media(),host=new Fake(),canvas=new Fake();
 const style={fontFamily:'Arial',fontSize:'64px',color:'#24364b'};
 const doc={createElement:()=>new Fake(),fonts:{load:vi.fn(()=>fonts),ready:Promise.resolve()},documentElement:new Fake(),body:new Fake()};
 const disconnect=vi.fn(),intersections:((entries:{isIntersecting:boolean}[])=>void)[]=[];
 vi.stubGlobal('window',{getComputedStyle:()=>style,devicePixelRatio:3,matchMedia:()=>media});vi.stubGlobal('document',doc);
 vi.stubGlobal('requestAnimationFrame',request);vi.stubGlobal('cancelAnimationFrame',cancel);
 vi.stubGlobal('ResizeObserver',class{observe(){}disconnect=disconnect;});
 vi.stubGlobal('IntersectionObserver',class{constructor(fn:(entries:{isIntersecting:boolean}[])=>void){intersections.push(fn);}observe(){}disconnect=disconnect;});
 vi.stubGlobal('MutationObserver',class{observe(){}disconnect=disconnect;});
 const options={...PARTICLE_TYPE,text:'BriefReady',fontSize:64};
 const create=(extra:Parameters<typeof createParticleType>[3]={})=>createParticleType(host as unknown as HTMLElement,canvas as unknown as HTMLCanvasElement,options,extra);
 const tick=(time:number)=>{const callbacks=[...frames.values()];frames.clear();callbacks.forEach(fn=>fn(time));};
 return {ctx,host,canvas,doc,media,frames,intersections,disconnect,create,tick,options};
}
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});
describe('Supplied particle engine executed with controlled canvas/font/observer fixtures',()=>{
 it('waits for the actual font promise before sampling, then caps DPR and count',async()=>{let release!:()=>void;const fonts=new Promise<void>(resolve=>{release=resolve;});const f=fixture({fonts}),handle=f.create();expect(f.ctx.fillText).not.toHaveBeenCalled();expect(handle.stats().particles).toBe(0);release();await vi.waitFor(()=>expect(handle.stats().particles).toBeGreaterThan(0));expect(f.doc.fonts.load).toHaveBeenCalledWith('700 64px Arial');expect(handle.stats().particles).toBeLessThanOrEqual(5200);expect(f.canvas.width).toBe(1968);expect(f.canvas.height).toBe(968);handle.destroy();});
 it('runs the spiral then stops gathering after duration plus stagger',async()=>{const f=fixture(),h=f.create();await vi.waitFor(()=>expect(h.stats().particles).toBeGreaterThan(0));expect(h.stats().gathering).toBe(true);const now=performance.now();f.tick(now+4100);expect(h.stats().gathering).toBe(false);expect(f.ctx.rect).toHaveBeenCalled();expect(f.ctx.drawImage).not.toHaveBeenCalled();h.destroy();});
 it('reduced motion produces a settled static frame with no continuing loop or burst',async()=>{const f=fixture({reduced:true}),h=f.create();await vi.waitFor(()=>expect(h.stats().particles).toBeGreaterThan(0));f.tick(performance.now()+100);expect(h.stats().gathering).toBe(false);expect(h.stats().awake).toBe(false);f.canvas.dispatchEvent(Object.assign(new Event('pointerdown'),{clientX:492,clientY:242}));expect(h.stats().awake).toBe(false);h.destroy();});
 it('sleeps outside the viewport and wakes on re-entry',async()=>{const f=fixture(),h=f.create();await vi.waitFor(()=>expect(h.stats().particles).toBeGreaterThan(0));f.intersections[0]!([{isIntersecting:false}]);f.tick(performance.now()+100);expect(h.stats().awake).toBe(false);f.intersections[0]!([{isIntersecting:true}]);expect(h.stats().awake).toBe(true);h.destroy();});
 it('tears down observers and queued frames, including pending font completion',async()=>{let release!:()=>void;const f=fixture({fonts:new Promise<void>(resolve=>{release=resolve;})}),h=f.create();h.destroy();release();await Promise.resolve();await Promise.resolve();expect(f.ctx.fillText).not.toHaveBeenCalled();expect(f.frames.size).toBe(0);expect(f.disconnect).toHaveBeenCalledTimes(3);});
 it('live reduced-motion changes settle the intro and remove drift',async()=>{const f=fixture(),h=f.create();await vi.waitFor(()=>expect(h.stats().particles).toBeGreaterThan(0));f.media.set(true);f.tick(performance.now()+100);expect(h.stats().gathering).toBe(false);expect(h.stats().awake).toBe(false);h.destroy();});
});
describe('Approved motion and marketing contracts',()=>{
 it('keeps the exact numeric particle and spring settings',()=>{expect(PARTICLE_TYPE).toMatchObject({particleSize:1.3,density:2,scatter:300,gatherDuration:3000,stagger:900,burstStrength:2,pointerRepel:36,repelRadius:170,idleDrift:1.6,intro:'spiral',color:'#3b354b',highlightColor:'#d9b2bb',glow:false});expect(WIPE_DOWN).toEqual({lineOut:{y:'-110%'},lineIn:{y:'0%'},lineConfig:{tension:210,friction:26},lineStagger:90});expect(BOUNCE_UP).toEqual({letterOut:{opacity:0,y:30},letterIn:{opacity:1,y:0},letterConfig:{tension:420,friction:12},letterStagger:28});});
 it('answers real capabilities without claiming accounts, OCR or project approval',()=>{expect(faqItems).toHaveLength(6);expect(faqItems.every(item=>item.answer.length>100)).toBe(true);const text=faqItems.map(item=>item.answer).join(' ');expect(text).toContain('OCR is not enabled');expect(text).toContain('There is no account or cloud saving');expect(text).toContain('It is not approval');});
});
