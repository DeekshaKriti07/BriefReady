import { releaseProxy, wrap } from 'comlink';
import type { Remote } from 'comlink';
import type { Analysis, AnalyzeOptions } from '../engine/analyze';
import type { WorkerAPI } from './worker';
import { PatchInputSchema, ReviewInputSchema } from '../contract/schemas';
import type { PatchInput, PatchOutput, SourceRecord } from '../contract/schemas';
import { WorkerTimeoutError,WorkerWatchdog } from './watchdog';

export async function retryWorkerReady(ping:()=>Promise<boolean>):Promise<boolean>{
  try{return await ping();}
  catch(error){
    if(!(error instanceof WorkerTimeoutError))throw error;
    return ping();
  }
}

export class EngineClient {
  private readonly watchdog:WorkerWatchdog<Remote<WorkerAPI>>;
  constructor(){
    this.watchdog=new WorkerWatchdog(()=>{
      const worker=new Worker(new URL('./worker.ts',import.meta.url),{type:'module',name:'briefready-rules'});
      const api=wrap<WorkerAPI>(worker);
      const failed=()=>this.watchdog.restart(new Error('The local worker failed. Your text is unchanged; retry to start a replacement.'),false);
      worker.addEventListener('error',failed);worker.addEventListener('messageerror',failed);
      return {api,release:()=>api[releaseProxy](),terminate:()=>{worker.removeEventListener('error',failed);worker.removeEventListener('messageerror',failed);worker.terminate();}};
    });
  }
  ready():Promise<boolean>{return retryWorkerReady(()=>this.watchdog.run(api=>api.ping()));}
  analyze(source:string,options:AnalyzeOptions={},readByYouIds:string[]=[],sources:SourceRecord[]=[]):Promise<Analysis>{
    const request=ReviewInputSchema.parse({source,options,readByYouIds});
    return this.watchdog.run(api=>api.analyze(request.source,request.options,request.readByYouIds,sources));
  }
  patch(input:PatchInput,sources:SourceRecord[]=[]):Promise<PatchOutput>{
    const request=PatchInputSchema.parse(input);
    return this.watchdog.run(api=>api.patch(request,sources));
  }
  dispose():void{this.watchdog.dispose();}
}
