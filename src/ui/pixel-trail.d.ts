export interface PixelTrailOptions {
  /** Omit for a viewport overlay; pass a hero/card element for a scoped effect. */
  container?: HTMLElement;
  cell?: number;
  gap?: number;
  decay?: number;
}
export function mountPixelTrail(options?: PixelTrailOptions): () => void;
export function traceGridSegment(x0:number,y0:number,x1:number,y1:number,cell:number,visit:(col:number,row:number)=>void):void;
export function clipSegment(x0:number,y0:number,x1:number,y1:number,width:number,height:number):[number,number,number,number]|null;
