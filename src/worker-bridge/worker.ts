import { expose } from 'comlink';
import { applyPatch } from '../patch/apply';
import { reviewRequest } from '../patch/review';
import type { AnalyzeOptions, PatchInput, SourceRecord } from '../contract/schemas';
const api={
  ping(){return true;},
  analyze(source:string,options:AnalyzeOptions={},readByYouIds:string[]=[],sources:SourceRecord[]=[]){
    return reviewRequest({source,options,readByYouIds},sources);
  },
  patch(input:PatchInput,sources:SourceRecord[]=[]){return applyPatch(input,sources);},
};
export type WorkerAPI=typeof api;
expose(api);
