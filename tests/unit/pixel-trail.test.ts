import {afterEach,describe,it,expect,vi} from 'vitest';
import {mountPixelTrail,traceGridSegment,clipSegment} from '../../src/ui/pixel-trail.js';

function environment({fine=true,reduced=false,dpr=3}={}){
 class Media extends EventTarget{constructor(public matches:boolean){super();}set(value:boolean){this.matches=value;this.dispatchEvent(new Event('change'));}}
 const fineMedia=new Media(fine),reducedMedia=new Media(reduced),dprMedia=new Media(true);
 const frames=new Map<number,FrameRequestCallback>();let next=0;
 const alphas:number[]=[];
 const ctx={globalAlpha:1,fillStyle:undefined as unknown,strokeStyle:'',lineWidth:1,setTransform:vi.fn(),clearRect:vi.fn(),fillRect:vi.fn(()=>alphas.push(ctx.globalAlpha)),strokeRect:vi.fn(),createLinearGradient:vi.fn(()=>({addColorStop:vi.fn()}))};
 class ElementFake extends EventTarget{
  className='';style:Record<string,string>={};attrs:Record<string,string>={};children:ElementFake[]=[];parent?:ElementFake;width=0;height=0;interactive=false;rect={left:40,top:30,width:200,height:100};
  closest=vi.fn((selector:string)=>selector==='a, button, input'&&this.interactive?this:null);
  setAttribute(key:string,value:string){this.attrs[key]=value;}
  append(el:ElementFake){el.parent=this;this.children.push(el);}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(el=>el!==this);}
  getContext(){return ctx;}
  getBoundingClientRect(){return this.rect;}
 }
 const root=new ElementFake(),body=new ElementFake();
 const doc=Object.assign(new EventTarget(),{documentElement:root,body,hidden:false,createElement:vi.fn(()=>new ElementFake())});
 const win=Object.assign(new EventTarget(),{innerWidth:320,innerHeight:180,devicePixelRatio:dpr,matchMedia:vi.fn((q:string)=>q.includes('prefers-reduced-motion')?reducedMedia:q.includes('hover: hover')?fineMedia:dprMedia),requestAnimationFrame:vi.fn((fn:FrameRequestCallback)=>{frames.set(++next,fn);return next;}),cancelAnimationFrame:vi.fn((id:number)=>frames.delete(id))});
 const disconnect=vi.fn();
 vi.stubGlobal('window',win);vi.stubGlobal('document',doc);vi.stubGlobal('Element',ElementFake);vi.stubGlobal('ResizeObserver',class{observe=vi.fn();disconnect=disconnect;});
 const tick=()=>{const batch=[...frames.values()];frames.clear();batch.forEach(fn=>fn(0));};
 const move=(x:number,y:number,interactive=false,pointerType='mouse')=>{const target=new ElementFake();target.interactive=interactive;const event=Object.assign(new Event('pointermove'),{clientX:x,clientY:y,pointerType});Object.defineProperty(event,'target',{value:target});win.dispatchEvent(event);return target;};
 return {fineMedia,reducedMedia,frames,ctx,doc,win,root,body,tick,move,disconnect,ElementFake,alphas};
}
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});
describe('Pixel Trail pure grid traversal',()=>{
 it('fills every intervening cell during a fast move',()=>{const cells:string[]=[];traceGridSegment(2,3,202,3,20,(x,y)=>cells.push(`${x},${y}`));expect(cells).toEqual(Array.from({length:11},(_,i)=>`${i},0`));});
 it('traverses reverse movement and both neighbours at exact corners',()=>{const cells:string[]=[];traceGridSegment(45,45,5,5,20,(x,y)=>cells.push(`${x},${y}`));expect(cells[0]).toBe('2,2');expect(cells.at(-1)).toBe('0,0');expect(cells).toContain('1,2');expect(cells).toContain('2,1');});
 it('clips huge off-surface segments and excludes wholly outside segments',()=>{expect(clipSegment(-100000,10,100000,10,200,100)).toEqual([0,10,199.999999,10]);expect(clipSegment(-10,-10,-1,-1,200,100)).toBeNull();});
 it('handles stationary points and invalid cell parameters without looping',()=>{const visit=vi.fn();traceGridSegment(2,2,2,2,20,visit);expect(visit).toHaveBeenCalledExactlyOnceWith(0,0);traceGridSegment(2,2,3,3,0,visit);expect(visit).toHaveBeenCalledTimes(1);});
});
describe('Pixel Trail lifecycle with controlled DOM/media/rAF fixtures',()=>{
 it.each([{fine:false,reduced:false},{fine:true,reduced:true}])('does not mount for disallowed media %j',settings=>{const e=environment(settings),stop=mountPixelTrail();expect(e.body.children).toHaveLength(0);expect(e.frames.size).toBe(0);stop();});
 it('reacts immediately to reduced-motion and pointer media changes',()=>{const e=environment(),stop=mountPixelTrail();expect(e.body.children).toHaveLength(1);e.reducedMedia.set(true);expect(e.body.children).toHaveLength(0);expect(e.frames.size).toBe(0);e.reducedMedia.set(false);expect(e.body.children).toHaveLength(1);e.fineMedia.set(false);expect(e.body.children).toHaveLength(0);e.fineMedia.set(true);expect(e.body.children).toHaveLength(1);stop();});
 it('uses viewport dimensions and caps the backing DPR at two',()=>{const e=environment(),stop=mountPixelTrail();e.tick();const layer=e.body.children[0]!,canvas=layer.children[0]!;expect(layer.attrs['aria-hidden']).toBe('true');expect(canvas.attrs['aria-hidden']).toBe('true');expect(canvas.width).toBe(640);expect(canvas.height).toBe(360);expect(e.ctx.setTransform).toHaveBeenCalledWith(2,0,0,2,0,0);stop();});
 it('preserves fractional DPR below one rather than upscaling it',()=>{const e=environment({dpr:.75}),stop=mountPixelTrail();e.tick();expect(e.body.children[0]!.children[0]!.width).toBe(240);expect(e.body.children[0]!.children[0]!.height).toBe(135);stop();});
 it('schedules one frame, interpolates, ignites at one and decays by 0.94',()=>{const e=environment(),stop=mountPixelTrail();e.tick();e.move(2,3);e.move(102,3);expect(e.frames.size).toBe(1);e.tick();expect(e.ctx.fillRect).toHaveBeenCalledTimes(6);expect(e.ctx.fillRect).toHaveBeenCalledWith(101,1,18,18);expect(e.alphas).toEqual(Array(6).fill(1));e.tick();expect(e.alphas.slice(-6)).toEqual(Array(6).fill(.94));for(let i=0;i<90;i++)e.tick();expect(e.frames.size).toBe(0);stop();});
 it('uses container-relative coordinates, follows resize/scroll and isolates hover classification',()=>{const e=environment(),host=new e.ElementFake(),stop=mountPixelTrail({container:host as unknown as HTMLElement});e.tick();const target=e.move(45,35,true);e.tick();expect(e.body.children[0]!.style.left).toBe('40px');expect(e.body.children[0]!.children[0]!.width).toBe(400);expect(e.ctx.fillRect).toHaveBeenCalledWith(1,1,18,18);expect(target.closest).toHaveBeenCalledWith('a, button, input');expect(e.ctx.strokeRect).toHaveBeenCalled();host.rect.width=300;host.rect.left=20;e.win.dispatchEvent(new Event('resize'));e.tick();expect(e.body.children[0]!.children[0]!.width).toBe(600);expect(e.body.children[0]!.style.left).toBe('20px');stop();});
 it('ignores touch events and pauses/clears on document visibility change',()=>{const e=environment(),stop=mountPixelTrail();e.tick();e.move(5,5,false,'touch');expect(e.frames.size).toBe(0);e.move(5,5);e.tick();e.doc.hidden=true;e.doc.dispatchEvent(new Event('visibilitychange'));expect(e.frames.size).toBe(0);e.doc.hidden=false;e.doc.dispatchEvent(new Event('visibilitychange'));expect(e.frames.size).toBe(1);stop();});
 it('fully tears down and remains disposed despite subsequent input/media events',()=>{const e=environment(),stop=mountPixelTrail();e.move(5,5);stop();stop();expect(e.body.children).toHaveLength(0);expect(e.frames.size).toBe(0);expect(e.disconnect).toHaveBeenCalledTimes(1);e.move(20,20);e.win.dispatchEvent(new Event('resize'));e.reducedMedia.set(true);e.reducedMedia.set(false);expect(e.body.children).toHaveLength(0);expect(e.frames.size).toBe(0);});
 it('rejects non-decaying or nonsensical configuration',()=>{environment();expect(()=>mountPixelTrail({decay:1})).toThrow(RangeError);expect(()=>mountPixelTrail({cell:20,gap:20})).toThrow(RangeError);});
});
