import { describe, expect, it } from 'vitest';
import { JsonExportSchema } from '../../src/contract/schemas';
import { analyze } from '../../src/engine/analyze';
import { applyPatch } from '../../src/patch/apply';
import { buildBriefText, buildJsonExport, formatAnalysisJson, formatQuestions } from '../../src/ui/exports';

const example1 = 'Build a modern website quickly';
const example2Reply = "5 pages: home, about, services, contact, blog. Need by 20 Dec. I'll send text and photos.";

describe('structured JSON export', () => {
  it('exports validated analysis data with schemaVersion 1.0.0 and all required sections', () => {
    const analysis = analyze(example1);
    const exported = buildJsonExport(analysis);

    expect(JsonExportSchema.safeParse(exported).success).toBe(true);
    expect(exported.schemaVersion).toBe('1.0.0');
    expect(exported.packId).toBe('website');
    expect(exported.source).toBe(example1);
    expect(exported.readiness).toEqual({
      settled: analysis.settled,
      total: analysis.total,
      percent: analysis.percent,
      gate: analysis.gate,
    });
    expect(exported.blockers).toEqual(analysis.blockers);
    expect(exported.brief).toEqual(analysis.brief);
    expect(exported.diagnostics).toEqual(analysis.diagnostics);
    expect(exported.ignored).toEqual(analysis.ignored);
    expect(exported.questions).toEqual(analysis.questions);
  });

  it('produces deterministic JSON output for identical analysis inputs', () => {
    const first = formatAnalysisJson(analyze(example1));
    const second = formatAnalysisJson(analyze(example1));
    expect(first).toBe(second);
    expect(first.endsWith('\n')).toBe(true);
    expect(JSON.parse(first)).toEqual(buildJsonExport(analyze(example1)));
  });

  it('preserves exact UTF-16 offsets for emoji surrogate pairs', () => {
    const source = '😀 website\n5 pages';
    const analysis = analyze(source);
    const parsed = JSON.parse(formatAnalysisJson(analysis));

    expect(JsonExportSchema.safeParse(parsed).success).toBe(true);
    expect(parsed.source).toBe(source);
    const deliverable = parsed.diagnostics.find((d: { ruleId: string }) => d.ruleId === 'BR-101');
    expect(deliverable?.quote).toEqual({ text: 'website', start: 3, end: 10 });
    expect(source.slice(deliverable.quote.start, deliverable.quote.end)).toBe('website');
  });

  it('preserves CRLF line endings verbatim without normalization', () => {
    const source = 'hey!\r\nwebsite\r\n5 pages\r\nNeed by 20 Dec';
    const analysis = analyze(source);
    const parsed = JSON.parse(formatAnalysisJson(analysis));

    expect(JsonExportSchema.safeParse(parsed).success).toBe(true);
    expect(parsed.source).toBe(source);
    for (const diagnostic of parsed.diagnostics) {
      if (diagnostic.quote) {
        expect(source.slice(diagnostic.quote.start, diagnostic.quote.end)).toBe(diagnostic.quote.text);
      }
    }
    for (const span of parsed.ignored) {
      expect(source.slice(span.start, span.end)).toBe(span.text);
    }
  });

  it('supports patch-loop analysis updates without altering original quotes', () => {
    const patched = applyPatch({
      source: example1,
      reply: example2Reply,
      replyAuthor: 'client',
      declareReplyContentOwner: true,
    });
    const exported = buildJsonExport(patched.analysis);

    expect(JsonExportSchema.safeParse(exported).success).toBe(true);
    expect(exported.source).toBe(`${example1}\n${example2Reply}`);
    expect(exported.readiness).toEqual({
      settled: 4,
      total: 7,
      percent: 57,
      gate: 'BLOCKED',
    });
    expect(exported.blockers).toEqual(['features', 'done', 'budget']);
    expect(exported.brief.checklist.map(c => c.text)).toEqual([
      'website',
      '5 pages: home, about, services, contact, blog',
      "I'll send text and photos",
      'Need by 20 Dec',
    ]);
  });

  it('rejects tampered quotes, invented brief evidence, readiness mismatches, and extra fields', () => {
    const valid = buildJsonExport(analyze(example1));

    const tamperedQuote = structuredClone(valid);
    tamperedQuote.diagnostics[0]!.quote!.text = 'invented';
    expect(JsonExportSchema.safeParse(tamperedQuote).success).toBe(false);

    const shiftedOffset = structuredClone(valid);
    shiftedOffset.diagnostics[0]!.quote!.start += 1;
    shiftedOffset.diagnostics[0]!.quote!.end += 1;
    expect(JsonExportSchema.safeParse(shiftedOffset).success).toBe(false);

    const inventedBriefField = structuredClone(valid);
    inventedBriefField.brief.fields[0] = {
      slot: 'deliverable',
      status: 'settled',
      value: 'mobile app',
      evidenceIds: ['BR-101:15:22'],
    };
    expect(JsonExportSchema.safeParse(inventedBriefField).success).toBe(false);

    const inventedChecklist = structuredClone(valid);
    inventedChecklist.brief.checklist[0] = {
      text: 'invented item',
      evidenceIds: ['BR-101:15:22'],
    };
    expect(JsonExportSchema.safeParse(inventedChecklist).success).toBe(false);

    const mismatchedGate = structuredClone(valid);
    mismatchedGate.readiness.gate = 'READY';
    expect(JsonExportSchema.safeParse(mismatchedGate).success).toBe(false);

    const extraField = { ...valid, manualDraft: 'unverified edit' };
    expect(JsonExportSchema.safeParse(extraField).success).toBe(false);

    const tamperedAnalysis = structuredClone(analyze(example1));
    tamperedAnalysis.diagnostics[0]!.quote!.text = 'tampered';
    expect(() => formatAnalysisJson(tamperedAnalysis)).toThrow();
  });

  it('preserves existing text and question clipboard export outputs', () => {
    const analysis = analyze(example1);
    const briefText = buildBriefText(analysis);
    const chatQuestions = formatQuestions(analysis, 'chat');

    expect(briefText).toContain('Deliverable: website');
    expect(briefText).toContain('DELIVERABLES CHECKLIST\n[ ] website');
    expect(chatQuestions).toContain('To clarify your request:');
  });
});
