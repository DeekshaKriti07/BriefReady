import { describe, expect, it } from 'vitest';
import { performance } from 'node:perf_hooks';
import { loadPack } from '../../src/engine/analyze';
import { matchRules } from '../../src/engine/match';
import { segment } from '../../src/engine/text';
import { detectConflicts } from '../../src/engine/conflicts';

function benchText(size: number): string {
  const unit = 'website. 5 pages. features: login + blog. Need by 20 Dec. budget 50000 rupees.\n';
  return unit.repeat(Math.ceil(size / unit.length)).slice(0, size);
}

describe('Phase 5 benchmark harness (1k, 10k, 50k, 100k)', () => {
  it('measures linear-ish scaling across 1k, 10k, 50k, and 100k without quadratic blowup', () => {
    const pack = loadPack('website');
    const results: Array<{ size: number; segmentMs: number; matchMs: number; totalMs: number; segments: number }> = [];
    for (const size of [1_000, 10_000, 50_000, 100_000]) {
      const text = benchText(size);
      const t0 = performance.now();
      const segs = segment(text);
      const t1 = performance.now();
      const diags = segs.flatMap(s => matchRules(pack, s).map((m, idx) => ({
        id: `${m.rule.id}:${m.start}:${m.end}:${idx}`,
        ruleId: m.rule.id,
        slot: m.rule.slot,
        status: m.rule.status,
        quote: { text: text.slice(m.start, m.end), start: m.start, end: m.end },
        trace: ['bench'],
        dependencies: [],
      })));
      detectConflicts(pack, diags);
      const t2 = performance.now();
      results.push({
        size,
        segmentMs: Number((t1 - t0).toFixed(2)),
        matchMs: Number((t2 - t1).toFixed(2)),
        totalMs: Number((t2 - t0).toFixed(2)),
        segments: segs.length,
      });
    }
    console.info('BENCHMARK_RESULTS:', JSON.stringify(results));
    const fiftyK = results.find(r => r.size === 50_000)!;
    const hundredK = results.find(r => r.size === 100_000)!;
    expect(fiftyK.totalMs).toBeLessThan(1000);
    expect(hundredK.totalMs).toBeLessThan(2500);
  }, 15000);
});
