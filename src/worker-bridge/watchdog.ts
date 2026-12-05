export interface ManagedSession<API> {
  api:API;
  terminate:()=>void;
  release?:()=>void;
}
export class WorkerTimeoutError extends Error {
  constructor(){super('The local worker timed out and was restarted. Your text is unchanged; please try again.');this.name='WorkerTimeoutError';}
}
interface Pending {timer:ReturnType<typeof setTimeout>;reject:(reason:Error)=>void}

/** Timer lives on the caller/main thread; it still runs if the worker event loop hangs. */
export class WorkerWatchdog<API> {
  private session:ManagedSession<API>|undefined;
  private readonly pending=new Map<symbol,Pending>();
  private disposed=false;
  constructor(private readonly factory:()=>ManagedSession<API>,private readonly timeoutMs=5000){
    if(!Number.isFinite(timeoutMs)||timeoutMs<=0)throw new Error('Worker timeout must be positive.');
    this.session=factory();
  }
  run<Result>(task:(api:API)=>PromiseLike<Result>):Promise<Result>{
    if(this.disposed)return Promise.reject(new Error('Worker client is disposed.'));
    if(!this.session){try{this.session=this.factory();}catch(error){return Promise.reject(error);}}
    const session=this.session;
    return new Promise<Result>((resolve,reject)=>{
      const key=Symbol('worker-call');
      const timer=setTimeout(()=>this.restart(new WorkerTimeoutError()),this.timeoutMs);
      this.pending.set(key,{timer,reject});
      const finish=(outcome:()=>void)=>{const call=this.pending.get(key);if(!call)return;clearTimeout(call.timer);this.pending.delete(key);outcome();};
      try{Promise.resolve(task(session.api)).then(value=>finish(()=>resolve(value)),error=>finish(()=>reject(error)));}
      catch(error){finish(()=>reject(error));}
    });
  }
  restart(reason:Error,eager=true):void{
    if(this.disposed)return;
    this.stop(reason);
    // Attempt replacement immediately. A factory error remains retryable on the next call.
    if(eager){try{this.session=this.factory();}catch{this.session=undefined;}}
  }
  dispose():void{
    if(this.disposed)return;this.disposed=true;this.stop(new Error('Worker client is disposed.'));
  }
  private stop(reason:Error):void{
    const old=this.session;this.session=undefined;
    // Reject every outstanding call before cleanup; stale replies can never resolve them.
    for(const {timer,reject} of this.pending.values()){clearTimeout(timer);reject(reason);}
    this.pending.clear();
    try{old?.release?.();}catch{/* A broken worker cannot be required to acknowledge release. */}
    try{old?.terminate();}catch{/* Still reject calls if host cleanup already happened. */}
  }
}
