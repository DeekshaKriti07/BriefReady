export interface Region {x:number;y:number;width:number;height:number}
export function validRegion(r:Region):boolean{return Object.values(r).every(Number.isFinite)&&r.x>=0&&r.y>=0&&r.width>0&&r.height>0&&r.x+r.width<=100.001&&r.y+r.height<=100.001;}
export function sourceLocation(source:string,quote:string,start:number):{start:number;end:number;line:number}|undefined{
 if(!quote||!Number.isInteger(start)||start<0||source.slice(start,start+quote.length)!==quote)return;
 return {start,end:start+quote.length,line:source.slice(0,start).split('\n').length};
}
export function locateUniqueQuote(source:string,quote:string):ReturnType<typeof sourceLocation>{
 if(!quote)return;const start=source.indexOf(quote);if(start<0||source.indexOf(quote,start+1)>=0)return;return sourceLocation(source,quote,start);
}
export interface LocalMapping {id:number;instruction:string;intent:'keep'|'change'|'exclude'|'reference';author:'client'|'freelancer';reference:Region;build:Region;referenceName:string;buildName:string;example:boolean}
export const exampleConflictSource='The request says 5 pages.\nThe follow-up says 8 pages.';
export const exampleQuestions=['How many pages are needed, and which ones?','What date does the website need to be live?','What is the agreed budget?'];
export function safeImage(file:Pick<File,'type'|'size'>):boolean{return ['image/png','image/jpeg'].includes(file.type)&&file.size>0&&file.size<=8*1024*1024;}
export function combineReplyDraft(existing:string,transcript:string):string{return existing?existing+'\n'+transcript:transcript;}
export type DeskTab='compare'|'voice'|'conflicts'|'mapping'|'states';
export const deskTabs:DeskTab[]=['compare','voice','conflicts','mapping','states'];
