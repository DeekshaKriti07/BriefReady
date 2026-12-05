import { expose } from 'comlink';
import { applyPatch } from '../patch/apply';
import { reviewRequest } from '../patch/review';
import type { AnalyzeOptions, PatchInput } from '../contract/schemas';
const api={
  ping(){return true;},
  analyze(source:string,options:AnalyzeOptions={},readByYouIds:string[]=[]){
    return reviewRequest({source,options,readByYouIds});
  },
  patch(input:PatchInput){return applyPatch(input);},
};
export type WorkerAPI=typeof api;
expose(api);
