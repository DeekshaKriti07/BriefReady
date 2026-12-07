import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import brokenPack from '../fixtures/broken-pack.json';
import { AnalysisSchema, DiagnosticSchema, SlotSchema, PackSchema, BriefSchema, QuestionSchema, PatchResultSchema } from '../../src/contract/schemas';
import { analyze } from '../../src/engine/analyze';

const slot = { id: 'deliverable', label: 'Deliverable', weight: 3, advisory: false, requiresDeclaration: false };
const diagnostic = { id: 'd1', ruleId: 'BR-101', slot: 'deliverable', status: 'ok', quote: { text: 'website', start: 15, end: 22 }, trace: ['phrase match'], dependencies: [] };
const brief = { fields: [{ slot: 'deliverable', status: 'settled', value: 'website', evidenceIds: ['d1'] }], checklist: [{ text: 'website', evidenceIds: ['d1'] }] };
const pack = { id: 'website', version: '1.0.0', slots: [slot], rules: [{ id: 'BR-101', slot: 'deliverable', pattern: { type: 'phrase', tokens: ['website'] }, status: 'ok', blocking: true }], ignored: ['please'], hedges: ['maybe'], negations: ['not'], settings: { negationWindow: 3, simpleFeatureThreshold: 5 } };

describe('M0 contracts', () => {
  it('accepts a sourced confirmed diagnostic', () => expect(DiagnosticSchema.parse(diagnostic)).toEqual(diagnostic));
  it('rejects warning diagnostics without a quote', () => expect(DiagnosticSchema.safeParse({ ...diagnostic, status: 'warning', quote: undefined }).success).toBe(false));
  it('requires missing diagnostics to have no quote', () => {
    expect(DiagnosticSchema.safeParse({ ...diagnostic, status: 'error', quote: undefined }).success).toBe(true);
    expect(DiagnosticSchema.safeParse({ ...diagnostic, status: 'error' }).success).toBe(false);
  });
  it('rejects reversed or inaccurate span lengths', () => {
    expect(DiagnosticSchema.safeParse({ ...diagnostic, quote: { text: 'website', start: 22, end: 15 } }).success).toBe(false);
    expect(DiagnosticSchema.safeParse({ ...diagnostic, quote: { text: 'website', start: 15, end: 21 } }).success).toBe(false);
  });
  it('validates UTF-16 span lengths for arbitrary strings (100 cases)', () => {
    fc.assert(fc.property(fc.string({ minLength: 1 }), fc.nat({ max: 20000 }), (text, start) => {
      expect(DiagnosticSchema.safeParse({ ...diagnostic, quote: { text, start, end: start + text.length } }).success).toBe(true);
    }), { numRuns: 100, seed: 20261203 });
  });
  it('rejects unknown fields including confidence', () => expect(DiagnosticSchema.safeParse({ ...diagnostic, confidence: 0.9 }).success).toBe(false));
  it('constrains slot weights to 1–3', () => {
    expect(SlotSchema.safeParse(slot).success).toBe(true);
    expect(SlotSchema.safeParse({ ...slot, weight: 4 }).success).toBe(false);
  });
  it('accepts a valid pack', () => expect(PackSchema.safeParse(pack).success).toBe(true));
  it('rejects the deliberately broken pack with clear issue paths', () => {
    const result = PackSchema.safeParse(brokenPack);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues.some(issue => issue.path.length > 0)).toBe(true);
  });
  it('rejects free-form regex patterns', () => expect(PackSchema.safeParse({ ...pack, rules: [{ ...pack.rules[0], pattern: { type: 'regex', expression: '.*' } }] }).success).toBe(false));
  it('rejects duplicate slots and rules and unknown slot references', () => {
    expect(PackSchema.safeParse({ ...pack, slots: [slot, slot] }).success).toBe(false);
    expect(PackSchema.safeParse({ ...pack, rules: [pack.rules[0], pack.rules[0]] }).success).toBe(false);
    expect(PackSchema.safeParse({ ...pack, rules: [{ ...pack.rules[0], slot: 'absent' }] }).success).toBe(false);
  });
  it('requires unresolved fields to read exactly To be confirmed', () => {
    expect(BriefSchema.safeParse(brief).success).toBe(true);
    expect(BriefSchema.safeParse({ fields: [{ slot: 'pages', status: 'unresolved', value: 'To be confirmed', evidenceIds: [] }], checklist: [] }).success).toBe(true);
    expect(BriefSchema.safeParse({ fields: [{ slot: 'pages', status: 'unresolved', value: 'Unknown', evidenceIds: [] }], checklist: [] }).success).toBe(false);
  });
  it('requires evidence for settled fields and checklist items', () => {
    expect(BriefSchema.safeParse({ ...brief, fields: [{ ...brief.fields[0], evidenceIds: [] }] }).success).toBe(false);
    expect(BriefSchema.safeParse({ ...brief, checklist: [{ text: 'Invented', evidenceIds: [] }] }).success).toBe(false);
  });
  it('validates the visible question priority formula', () => {
    const q = { ruleId: 'BR-303', slot: 'pages', text: 'Which pages?', severity: 2, weight: 3, dependents: 2, priority: 33 };
    expect(QuestionSchema.safeParse(q).success).toBe(true);
    expect(QuestionSchema.safeParse({ ...q, priority: 32 }).success).toBe(false);
  });
  it('requires patch change explanations', () => {
    const patch = { source: 'website', brief, added: ['d1'], removed: [], changed: [], explanations: [{ diagnosticId: 'd1', reason: 'Added source evidence' }], beforeSettled: 0, afterSettled: 1, total: 7, gate: 'BLOCKED', blockers: ['pages'] };
    expect(PatchResultSchema.safeParse(patch).success).toBe(true);
    expect(PatchResultSchema.safeParse({ ...patch, deltaPoints: 14 }).success).toBe(false);
    expect(PatchResultSchema.safeParse({ ...patch, explanations: [] }).success).toBe(false);
    expect(PatchResultSchema.safeParse({ ...patch, gate: 'READY' }).success).toBe(false);
  });
  it('requires every analysis conflict blocker and evidence link to be explained', () => {
    const valid = analyze('website. 5 pages. 8 pages.');
    expect(AnalysisSchema.safeParse(valid).success).toBe(true);
    expect(AnalysisSchema.safeParse({ ...valid, percent: 14 }).success).toBe(false);
    expect(AnalysisSchema.safeParse({ ...valid, blockers: valid.blockers.filter(id => id !== 'conflict:pages') }).success).toBe(false);
    const tampered = structuredClone(valid);
    tampered.conflicts[0]!.evidence[0]!.diagnosticId = 'BR-303:missing:';
    expect(AnalysisSchema.safeParse(tampered).success).toBe(false);
  });
});
