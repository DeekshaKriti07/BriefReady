import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { AnalyzeOptionsSchema, type Analysis } from '../../src/contract/schemas';
import { analyze } from '../../src/engine/analyze';
import { applyPatch } from '../../src/patch/apply';
import { MAX_INPUT } from '../../src/worker-bridge/input';

const text = z.string().trim().min(1);
const source = z.string().max(MAX_INPUT).refine(value => Boolean(value.trim()));
const seedId = z.string().regex(/^BR-S\d{2}$/);
const expectations = z.strictObject({
  settledQuotes: z.record(text, text),
  unresolved: z.array(text),
  conflicts: z.array(text),
  unclearSlots: z.array(text).optional(),
  reply: z.strictObject({
    status: z.enum(['mapped', 'ambiguous', 'unmapped']),
    unresolved: z.array(text),
  }).optional(),
}).refine(value =>
  Object.keys(value.settledQuotes).length + value.unresolved.length + value.conflicts.length +
  (value.unclearSlots?.length ?? 0) > 0 || value.reply !== undefined,
'Include at least one independent semantic expectation');

const request = z.strictObject({
  source,
  reply: source.optional(),
  options: AnalyzeOptionsSchema,
});
const seed = request.extend({
  id: seedId,
  category: text,
  expected: expectations.optional(),
  exploratory: text.optional(),
}).refine(value => Boolean(value.expected) || Boolean(value.exploratory),
  'Provide expectations or an exploratory rationale');

const accepted = request.extend({
  candidateId: text,
  seedId,
  originalSource: source,
  originalReply: source.optional(),
  origin: z.literal('adaption'),
  runOrExportId: text.optional(),
  status: z.literal('accepted'),
  reviewRationale: text,
  expectationsProvenance: text,
  reviewer: text.optional(),
  reviewDate: z.iso.date().optional(),
  expected: expectations,
});

const fixtures = (filename: string) =>
  readFileSync(new URL(`../fixtures/adaption/${filename}`, import.meta.url), 'utf8');
const seeds = seed.array().parse(JSON.parse(fixtures('seed-expectations.json')));
const candidates = accepted.array().parse(JSON.parse(fixtures('reviewed-requests.json')));
const bySeed = new Map(seeds.map(item => [item.id, item]));
const csvRow = (...cells: string[]) => cells.map(cell => `"${cell.replaceAll('"', '""')}"`).join(',');

function checkQuotes(result: Analysis, original: string): void {
  expect(result.source).toBe(original);
  const quotes = [
    ...result.ignored,
    ...result.diagnostics.flatMap(diagnostic => diagnostic.quote ? [diagnostic.quote] : []),
    ...result.conflicts.flatMap(conflict => conflict.evidence.map(evidence => evidence.quote)),
  ];
  for (const quote of quotes) {
    expect(Number.isInteger(quote.start) && Number.isInteger(quote.end)).toBe(true);
    expect(quote.start).toBeGreaterThanOrEqual(0);
    expect(quote.end).toBeGreaterThan(quote.start);
    expect(quote.end).toBeLessThanOrEqual(original.length);
    expect(original.slice(quote.start, quote.end)).toBe(quote.text);
  }
  for (const diagnostic of result.diagnostics) {
    if (diagnostic.line === undefined || !diagnostic.quote) continue;
    expect(diagnostic.line).toBe(original.slice(0, diagnostic.quote.start).split(/\r\n|\r|\n/).length);
  }
}

function checkUnresolved(result: Analysis, slot: string): void {
  expect(result.brief.fields.find(field => field.slot === slot)).toMatchObject({
    status: 'unresolved',
    value: 'To be confirmed',
    evidenceIds: [],
  });
}

function registerCase(id: string, example: z.infer<typeof request>, expected: z.infer<typeof expectations>): void {
  describe(id, () => {
    const run = () => analyze(example.source, example.options);
    const reply = example.reply;
    const runPatch = () => applyPatch({
      source: example.source, reply, options: example.options, replyAuthor: 'client',
    });

    it('verifies exact quote locations', () => {
      checkQuotes(run(), example.source);
      if (reply !== undefined) checkQuotes(runPatch().analysis, `${example.source}\n${reply}`);
    });

    it('is deterministic for identical input, options, and rule pack', () => {
      expect(run()).toEqual(run());
      if (reply !== undefined) expect(runPatch()).toEqual(runPatch());
    });

    it('matches independent decision and conflict expectations', () => {
      const result = run();
      expect(result.conflicts.map(conflict => conflict.slot).sort()).toEqual([...expected.conflicts].sort());
      for (const slot of new Set([...expected.unresolved, ...expected.conflicts])) {
        checkUnresolved(result, slot);
      }
      for (const [slot, quote] of Object.entries(expected.settledQuotes)) {
        const field = result.brief.fields.find(decision => decision.slot === slot);
        expect(field).toMatchObject({ status: 'settled', value: quote });
        expect(result.diagnostics.some(diagnostic =>
          diagnostic.slot === slot && diagnostic.status === 'ok' && diagnostic.quote?.text === quote &&
          field?.evidenceIds.includes(diagnostic.id),
        )).toBe(true);
      }
      for (const slot of expected.unclearSlots ?? []) {
        expect(result.diagnostics.some(diagnostic => diagnostic.status === 'warning' && diagnostic.slot === slot)).toBe(true);
      }
    });

    if (expected.reply) {
      const replyExpectation = expected.reply;
      it('maps the reply without inventing an answer', () => {
        const patch = runPatch();
        expect(patch.replyMapping.status).toBe(replyExpectation.status);
        for (const slot of replyExpectation.unresolved) checkUnresolved(patch.analysis, slot);
      });
    }
  });
}

describe('Adaption fixture intake', () => {
  it('keeps the upload limited to the published synthetic inputs', () => {
    expect(seeds.length).toBeGreaterThanOrEqual(24);
    expect(seeds.length).toBeLessThanOrEqual(30);
    expect(bySeed.size).toBe(seeds.length);
    expect(fixtures('seeds.csv').replace(/\r\n/g, '\n')).toBe([
      csvRow('seed_id', 'request', 'reply'),
      ...seeds.map(item => csvRow(item.id, item.source, item.reply ?? '')),
      '',
    ].join('\n'));
  });

  it('rejects pending and rejected rows even if the other fields are valid', () => {
    const positive = {
      candidateId: 'test-control', seedId: 'BR-S01', originalSource: 'Synthetic control.',
      source: 'Another synthetic control.', origin: 'adaption', status: 'accepted',
      options: {}, reviewRationale: 'Validation-only control.',
      expectationsProvenance: 'Validation-only control.',
      expected: { settledQuotes: {}, unresolved: ['budget'], conflicts: [] },
    };
    expect(accepted.safeParse(positive).success).toBe(true);
    for (const status of ['pending', 'rejected']) {
      expect(accepted.safeParse({ ...positive, status }).success).toBe(false);
    }
  });

  it('requires unique candidate IDs, exact original inputs, and reviewed reply context', () => {
    expect(new Set(candidates.map(item => item.candidateId)).size).toBe(candidates.length);
    for (const item of candidates) {
      const original = bySeed.get(item.seedId);
      expect(original, item.candidateId).toBeDefined();
      expect(item.originalSource).toBe(original?.source);
      expect(item.originalReply).toBe(original?.reply);
      expect(item.options).toEqual(original?.options);
      expect(Boolean(item.reply)).toBe(Boolean(original?.reply));
      expect(item.source !== item.originalSource || item.reply !== item.originalReply).toBe(true);
      if (item.reply !== undefined) {
        expect(item.expected.reply).toBeDefined();
        expect(item.source.length + 1 + item.reply.length).toBeLessThanOrEqual(MAX_INPUT);
      }
    }
  });
});

describe('Original synthetic seeds', () => {
  for (const item of seeds) {
    if (item.exploratory) it.skip(`${item.id} exploratory — ${item.exploratory}`, () => {});
    else if (item.expected) registerCase(item.id, item, item.expected);
  }
});

describe('Human-reviewed Adaption candidates', () => {
  if (!candidates.length) it.skip('Adaption evaluation pending — zero accepted candidates', () => {});
  for (const item of candidates) registerCase(item.candidateId, item, item.expected);
});
