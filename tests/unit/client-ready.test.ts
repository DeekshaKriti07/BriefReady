import {describe,expect,it,vi} from 'vitest';
import {retryWorkerReady} from '../../src/worker-bridge/client';
import {WorkerTimeoutError} from '../../src/worker-bridge/watchdog';

describe('worker readiness recovery',()=>{
  it('retries one replacement worker after a transient watchdog timeout',async()=>{
    const ping=vi.fn<()=>Promise<boolean>>()
      .mockRejectedValueOnce(new WorkerTimeoutError())
      .mockResolvedValueOnce(true);
    await expect(retryWorkerReady(ping)).resolves.toBe(true);
    expect(ping).toHaveBeenCalledTimes(2);
  });

  it('does not retry permanent worker failures',async()=>{
    const ping=vi.fn<()=>Promise<boolean>>().mockRejectedValue(new Error('worker load failure'));
    await expect(retryWorkerReady(ping)).rejects.toThrow('worker load failure');
    expect(ping).toHaveBeenCalledTimes(1);
  });
});
