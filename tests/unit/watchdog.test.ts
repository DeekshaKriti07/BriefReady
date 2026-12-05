import { afterEach,describe,expect,it,vi } from 'vitest';
import { Worker } from 'node:worker_threads';
import { createRequire } from 'node:module';
import { wrap,releaseProxy } from 'comlink';
import nodeEndpoint from 'comlink/dist/esm/node-adapter.mjs';
import { WorkerWatchdog,WorkerTimeoutError } from '../../src/worker-bridge/watchdog';
import type { ManagedSession } from '../../src/worker-bridge/watchdog';

afterEach(()=>vi.useRealTimers());
describe('M2 main-thread watchdog',()=>{
 it('terminates the hung session, rejects all pending calls, and eagerly starts one replacement',async()=>{
  vi.useFakeTimers();const terminate=vi.fn();const release=vi.fn();let generation=0;
  const watchdog=new WorkerWatchdog(()=>({api:{ping:()=>++generation===1?new Promise<string>(()=>{}):Promise.resolve('restarted')},terminate,release}),50);
  const first=watchdog.run(api=>api.ping());const rejected=expect(first).rejects.toBeInstanceOf(WorkerTimeoutError);
  await vi.advanceTimersByTimeAsync(50);await rejected;
  expect(terminate).toHaveBeenCalledTimes(1);expect(release).toHaveBeenCalledTimes(1);
  expect(await watchdog.run(api=>api.ping())).toBe('restarted');watchdog.dispose();
 });
 it('resolves completed calls without a restart, and disposal rejects pending calls',async()=>{
  vi.useFakeTimers();const terminate=vi.fn();const factory=vi.fn(()=>({api:{ping:()=>Promise.resolve('ok'),hang:()=>new Promise<void>(()=>{})},terminate}));
  const watchdog=new WorkerWatchdog(factory,50);expect(await watchdog.run(api=>api.ping())).toBe('ok');
  await vi.advanceTimersByTimeAsync(100);expect(factory).toHaveBeenCalledTimes(1);
  const pending=watchdog.run(api=>api.hang());const rejected=expect(pending).rejects.toThrow('disposed');watchdog.dispose();await rejected;
  expect(terminate).toHaveBeenCalledTimes(1);await expect(watchdog.run(api=>api.ping())).rejects.toThrow('disposed');
 });
 it('invalidates every concurrent call when one times out, restarting only once',async()=>{
  vi.useFakeTimers();const factory=vi.fn(()=>({api:{hang:()=>new Promise<void>(()=>{})},terminate:vi.fn()}));
  const watchdog=new WorkerWatchdog(factory,50);const a=watchdog.run(api=>api.hang()),b=watchdog.run(api=>api.hang());
  const ra=expect(a).rejects.toBeInstanceOf(WorkerTimeoutError),rb=expect(b).rejects.toBeInstanceOf(WorkerTimeoutError);
  await vi.advanceTimersByTimeAsync(50);await Promise.all([ra,rb]);expect(factory).toHaveBeenCalledTimes(2);watchdog.dispose();
 });
 it('does not restart on an ordinary RPC rejection',async()=>{
  const factory=vi.fn(()=>({api:{fail:()=>Promise.reject(new Error('Invalid request'))},terminate:vi.fn()}));
  const watchdog=new WorkerWatchdog(factory,50);try{await expect(watchdog.run(api=>api.fail())).rejects.toThrow('Invalid request');expect(factory).toHaveBeenCalledTimes(1);}finally{watchdog.dispose();}
 });
 it('invalidates a failed worker lazily to avoid an idle crash/restart loop',async()=>{
  const terminate=vi.fn();const factory=vi.fn(()=>({api:{ping:()=>Promise.resolve('ok')},terminate}));
  const watchdog=new WorkerWatchdog(factory,50);watchdog.restart(new Error('worker load failure'),false);
  expect(terminate).toHaveBeenCalledTimes(1);expect(factory).toHaveBeenCalledTimes(1);
  expect(await watchdog.run(api=>api.ping())).toBe('ok');expect(factory).toHaveBeenCalledTimes(2);watchdog.dispose();
 });
 it('rejects an unrecoverable factory error without leaking an in-flight timer',async()=>{
  vi.useFakeTimers();let generation=0;
  const watchdog=new WorkerWatchdog(()=>{if(++generation>1)throw new Error('Worker construction blocked');return {api:{hang:()=>new Promise<void>(()=>{})},terminate:vi.fn()};},50);
  const pending=watchdog.run(api=>api.hang());const rejected=expect(pending).rejects.toBeInstanceOf(WorkerTimeoutError);
  await vi.advanceTimersByTimeAsync(50);await rejected;
  await expect(watchdog.run(api=>api.hang())).rejects.toThrow('Worker construction blocked');expect(vi.getTimerCount()).toBe(0);watchdog.dispose();
 });
 it('recovers from a real infinite-loop Node worker through real Comlink (not a mocked hang)',async()=>{
  const require=createRequire(import.meta.url);let generation=0;const workers:Worker[]=[];const exits:Promise<number>[]=[];const terminated:number[]=[];const entered:Promise<void>[]=[];
  type API={ping:()=>Promise<string>};
  const factory=():ManagedSession<API>=>{
    const round=++generation;
    const code=`const {parentPort}=require('node:worker_threads');const {expose}=require(${JSON.stringify(require.resolve('comlink/dist/umd/comlink.js'))});const endpoint=require(${JSON.stringify(require.resolve('comlink/dist/umd/node-adapter.js'))});expose({ping(){${round===1?"parentPort.postMessage({type:'hang-entered'});while(true){}":"return 'healthy replacement'"}}},endpoint(parentPort));`;
    const worker=new Worker(code,{eval:true});entered.push(new Promise(resolve=>worker.on('message',(message:unknown)=>{if(typeof message==='object'&&message!==null&&'type' in message&&message.type==='hang-entered')resolve();})));workers.push(worker);exits.push(new Promise(resolve=>worker.once('exit',resolve)));
    const api=wrap<API>(nodeEndpoint(worker));
    return {api,terminate:()=>{terminated.push(round);void worker.terminate();},release:()=>api[releaseProxy]()};
  };
  const watchdog=new WorkerWatchdog(factory,1000);
  try{
    const rejection=expect(watchdog.run(api=>api.ping())).rejects.toBeInstanceOf(WorkerTimeoutError);
    await entered[0];await rejection;
    expect(terminated).toContain(1);expect(await exits[0]).toBe(1);expect(generation).toBe(2);
    expect(await watchdog.run(api=>api.ping())).toBe('healthy replacement');
  }finally{watchdog.dispose();await Promise.all(workers.map(w=>w.terminate()));}
 },10000);
});
