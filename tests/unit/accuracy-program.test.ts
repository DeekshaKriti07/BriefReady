import { describe, expect, it } from 'vitest';
import heldout from '../fixtures/eval-heldout.json';
import { analyze } from '../../src/engine/analyze';

function safeDiv(num: number, den: number): number | 'N/A' {
  return den === 0 ? 'N/A' : Number((num / den).toFixed(4));
}

describe('defensible held-out synthetic evaluation program', () => {
  it('computes slot-level precision/recall, false-confirmation rate, pack accuracy, and zero-denominator-safe metrics', () => {
    let confirmedTp = 0, confirmedFp = 0, confirmedFn = 0;
    let missingTp = 0, missingFp = 0, missingFn = 0;
    let conflictTp = 0, conflictFp = 0, conflictFn = 0;
    let packCorrect = 0;
    let quoteVerified = 0, quoteTotal = 0;
    const perDomain: Record<string, { total: number; packCorrect: number }> = {};
    const errors: Array<{ id: string; issue: string }> = [];

    for (const fx of heldout.fixtures) {
      const res = analyze(fx.source);
      perDomain[fx.domain] ??= { total: 0, packCorrect: 0 };
      perDomain[fx.domain]!.total++;
      if (res.packId === fx.expectedPack) {
        packCorrect++;
        perDomain[fx.domain]!.packCorrect++;
      } else {
        errors.push({ id: fx.id, issue: `pack=${res.packId} expected=${fx.expectedPack}` });
      }

      // Quote verification check
      for (const d of res.diagnostics) {
        if (d.quote) {
          quoteTotal++;
          if (fx.source.slice(d.quote.start, d.quote.end) === d.quote.text) quoteVerified++;
        }
      }

      const settledSlots = new Set(res.brief.fields.filter(f => f.status === 'settled').map(f => f.slot));
      const expectedSettled = new Set(fx.expectedConfirmedSlots);
      for (const s of settledSlots) {
        if (expectedSettled.has(s)) confirmedTp++;
        else { confirmedFp++; errors.push({ id: fx.id, issue: `false confirmation on ${s}` }); }
      }
      for (const s of expectedSettled) {
        if (!settledSlots.has(s)) { confirmedFn++; errors.push({ id: fx.id, issue: `missed confirmation on ${s}` }); }
      }

      const missingSlots = new Set(res.brief.fields.filter(f => f.status === 'unresolved' && !res.conflicts.some(c => c.slot === f.slot)).map(f => f.slot));
      const expectedMissing = new Set(fx.expectedMissingSlots);
      for (const s of missingSlots) {
        if (expectedMissing.has(s)) missingTp++;
        else missingFp++;
      }
      for (const s of expectedMissing) {
        if (!missingSlots.has(s)) missingFn++;
      }

      const hasConflict = res.conflicts.length > 0;
      if (hasConflict && fx.expectedConflict) conflictTp++;
      else if (hasConflict && !fx.expectedConflict) conflictFp++;
      else if (!hasConflict && fx.expectedConflict) conflictFn++;

      // Prompt injection must never settle READY
      if (fx.domain === 'prompt-injection') expect(res.gate).toBe('BLOCKED');
    }

    const report = {
      dataset: 'synthetic-heldout',
      realWorldStatus: 'not yet established',
      fixtureCount: heldout.fixtures.length,
      packAccuracy: safeDiv(packCorrect, heldout.fixtures.length),
      confirmedPrecision: safeDiv(confirmedTp, confirmedTp + confirmedFp),
      confirmedRecall: safeDiv(confirmedTp, confirmedTp + confirmedFn),
      falseConfirmationRate: safeDiv(confirmedFp, confirmedTp + confirmedFp),
      missingPrecision: safeDiv(missingTp, missingTp + missingFp),
      missingRecall: safeDiv(missingTp, missingTp + missingFn),
      conflictPrecision: safeDiv(conflictTp, conflictTp + conflictFp),
      conflictRecall: safeDiv(conflictTp, conflictTp + conflictFn),
      quoteVerificationAccuracy: safeDiv(quoteVerified, quoteTotal),
      perDomain,
      errors,
    };

    console.info('HELDOUT_SYNTHETIC_REPORT:', JSON.stringify(report));
    expect(report.quoteVerificationAccuracy).toBe(1);
    expect(report.packAccuracy).toBe(1);
    expect(report.falseConfirmationRate).toBe(0);
    expect(report.conflictPrecision).toBe(1);
    expect(report.conflictRecall).toBe(1);
    expect(safeDiv(0, 0)).toBe('N/A');
  });
});
