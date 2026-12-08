import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { analyze } from '../../src/engine/analyze';
import { applyPatch } from '../../src/patch/apply';

interface GoldFixture {
  id: string;
  category: string;
  source: string;
  declaredContentOwner?: boolean;
  expectedVagueQuotes: string[];
  expectedMissingSlots: string[];
  expectedConflictSlots: string[];
  reply: string;
  expectedMappingStatus: 'mapped' | 'ambiguous' | 'unmapped';
}

export function evaluateGoldSet() {
  const fixtures = JSON.parse(readFileSync(resolve('tests/fixtures/gold-set.json'), 'utf8')) as GoldFixture[];
  let vagueTp = 0, vagueFp = 0, vagueFn = 0;
  let missingTp = 0, missingFn = 0;
  let conflictTp = 0, conflictFp = 0, conflictFn = 0;
  let mappingCorrect = 0;

  const perFixture = fixtures.map(f => {
    const res = analyze(f.source, { declaredContentOwner: Boolean(f.declaredContentOwner) });
    const actualVague = new Set(
      res.diagnostics
        .filter(d => d.status === 'warning' && d.ruleId !== 'BR-000' && d.polarity !== 'negated' && d.quote)
        .map(d => d.quote!.text.toLowerCase()),
    );
    const expectedVague = new Set(f.expectedVagueQuotes.map(q => q.toLowerCase()));
    for (const v of actualVague) {
      if (expectedVague.has(v)) vagueTp++;
      else vagueFp++;
    }
    for (const e of expectedVague) {
      if (!actualVague.has(e)) vagueFn++;
    }

    const actualMissing = new Set(res.brief.fields.filter(field => field.status === 'unresolved').map(field => field.slot));
    for (const m of f.expectedMissingSlots) {
      if (actualMissing.has(m)) missingTp++;
      else missingFn++;
    }

    const actualConflicts = new Set(res.conflicts.map(c => c.slot));
    const expectedConflicts = new Set(f.expectedConflictSlots);
    for (const c of actualConflicts) {
      if (expectedConflicts.has(c)) conflictTp++;
      else conflictFp++;
    }
    for (const c of expectedConflicts) {
      if (!actualConflicts.has(c)) conflictFn++;
    }

    const patched = applyPatch({
      source: f.source,
      reply: f.reply,
      options: { declaredContentOwner: Boolean(f.declaredContentOwner) },
      replyAuthor: 'client',
    });
    const mapOk = patched.replyMapping.status === f.expectedMappingStatus;
    if (mapOk) mappingCorrect++;

    return {
      id: f.id,
      category: f.category,
      actualVague: [...actualVague],
      actualConflicts: [...actualConflicts],
      actualMapping: patched.replyMapping.status,
      mapOk,
    };
  });

  const safeDiv = (n: number, d: number) => (d === 0 ? 1 : n / d);
  const metrics = {
    fixtureCount: fixtures.length,
    vagueTermPrecision: Number(safeDiv(vagueTp, vagueTp + vagueFp).toFixed(4)),
    vagueTermRecall: Number(safeDiv(vagueTp, vagueTp + vagueFn).toFixed(4)),
    missingDecisionRecall: Number(safeDiv(missingTp, missingTp + missingFn).toFixed(4)),
    conflictPrecision: Number(safeDiv(conflictTp, conflictTp + conflictFp).toFixed(4)),
    conflictRecall: Number(safeDiv(conflictTp, conflictTp + conflictFn).toFixed(4)),
    replyMappingAccuracy: Number(safeDiv(mappingCorrect, fixtures.length).toFixed(4)),
  };
  return { metrics, perFixture };
}

describe('synthetic gold-set evaluation metrics', () => {
  it('evaluates >=30 labelled synthetic fixtures and meets deterministic metric thresholds', () => {
    const { metrics, perFixture } = evaluateGoldSet();
    console.info('GOLD_SET_METRICS:', JSON.stringify(metrics));
    expect(metrics.fixtureCount).toBeGreaterThanOrEqual(30);
    expect(perFixture).toHaveLength(metrics.fixtureCount);
    expect(metrics.vagueTermPrecision).toBeGreaterThanOrEqual(0.85);
    expect(metrics.vagueTermRecall).toBeGreaterThanOrEqual(0.85);
    expect(metrics.missingDecisionRecall).toBeGreaterThanOrEqual(0.95);
    expect(metrics.conflictPrecision).toBeGreaterThanOrEqual(0.95);
    expect(metrics.conflictRecall).toBeGreaterThanOrEqual(0.95);
    expect(metrics.replyMappingAccuracy).toBeGreaterThanOrEqual(0.9);
  });
});
