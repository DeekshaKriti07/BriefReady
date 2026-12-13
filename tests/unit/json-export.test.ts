import { describe, expect, it } from 'vitest';
import { JsonExportSchema } from '../../src/contract/schemas';
import type { ExtractionProvenance } from '../../src/contract/schemas';
import { analyze } from '../../src/engine/analyze';
import { applyPatch } from '../../src/patch/apply';
import { buildBriefText, buildJsonExport, formatAnalysisJson, formatQuestions } from '../../src/ui/exports';

const example1 = 'Build a modern website quickly';
const example2Reply = "5 pages: home, about, services, contact, blog. Need by 20 Dec. I'll send text and photos.";

describe('structured JSON export', () => {
  it('exports validated analysis data with schemaVersion 1.2.0 and omits false metrics and PDF metadata for non-PDF', () => {
    const analysis = analyze(example1);
    const exported = buildJsonExport(analysis);

    expect(JsonExportSchema.safeParse(exported).success).toBe(true);
    expect(exported.schemaVersion).toBe('1.2.0');
    expect(exported.packId).toBe('website');
    expect(exported.packVersion).toBeTruthy();
    expect(exported.completenessScore).toBe(analysis.completenessScore);
    const withSources = buildJsonExport({
      ...analysis,
      sources: [{ id: 'src:request', role: 'request', format: 'typed', text: example1, eligibility: 'accepted', revisionIntroduced: 1 }],
    });
    expect(withSources.sources?.length).toBe(1);
    expect(withSources.sources?.[0]?.eligibility).toBe('accepted');
    expect(exported.source).toBe(example1);
    expect(exported.sourceProvenance).toBeUndefined();
    expect('sourceProvenance' in JSON.parse(formatAnalysisJson(analysis))).toBe(false);
    expect(exported.readiness).toEqual({
      settled: analysis.settled,
      total: analysis.total,
      gate: analysis.gate,
    });
    expect(exported.readiness).not.toHaveProperty('percent');
    expect(exported.blockers).toEqual(analysis.blockers);
    expect(exported.brief).toEqual(analysis.brief);
    expect(exported.diagnostics).toEqual(analysis.diagnostics);
    expect(exported.ignored).toEqual(analysis.ignored);
    expect(exported.questions).toEqual(analysis.questions);
  });

  it('omits PDF metadata when provenance is TXT, MD, or DOCX', () => {
    const analysis = analyze(example1);
    for (const format of ['txt', 'md', 'docx'] as const) {
      const exported = buildJsonExport(analysis, { format });
      expect(exported.sourceProvenance).toBeUndefined();
      expect(JsonExportSchema.safeParse(exported).success).toBe(true);
    }
  });

  it('produces deterministic JSON output for identical analysis inputs', () => {
    const first = formatAnalysisJson(analyze(example1));
    const second = formatAnalysisJson(analyze(example1));
    expect(first).toBe(second);
    expect(first.endsWith('\n')).toBe(true);
    expect(JSON.parse(first)).toEqual(buildJsonExport(analyze(example1)));
  });

  it('exports blocked conflict evidence and rejects an unexplained conflict blocker', () => {
    const analysis = analyze('website. 5 pages. 8 pages.');
    const exported = buildJsonExport(analysis);
    expect(exported.conflicts).toEqual(analysis.conflicts);
    expect(exported.conflicts[0]).toMatchObject({
      id: 'conflict:pages',
      slot: 'pages',
      evidence: [
        { quote: { text: '5 pages', start: 9, end: 16 } },
        { quote: { text: '8 pages', start: 18, end: 25 } },
      ],
    });
    expect(exported.blockers).toContain('conflict:pages');
    expect(exported.blockers).not.toContain('pages');
    expect(exported.readiness.gate).toBe('BLOCKED');
    expect(JsonExportSchema.safeParse(exported).success).toBe(true);

    const missingExplanation = structuredClone(exported);
    missingExplanation.conflicts = [];
    expect(JsonExportSchema.safeParse(missingExplanation).success).toBe(false);
  });

  it('preserves PDF page provenance for every exported conflict quote', () => {
    const source='website. 5 pages.\n\n8 pages.';
    const provenance:ExtractionProvenance={format:'pdf',pdf:{pageCount:2,pages:[
      {page:1,start:0,end:17,hasText:true},{page:2,start:19,end:27,hasText:true},
    ]}};
    const exported=buildJsonExport(analyze(source),provenance);
    const evidence=exported.conflicts[0]!.evidence;
    expect(evidence.map(item=>item.quote.text)).toEqual(['5 pages','8 pages']);
    expect(evidence.map(item=>exported.sourceProvenance!.evidencePages.find(ref=>ref.diagnosticId===item.diagnosticId)?.pages)).toEqual([[1],[2]]);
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

  it('preserves exact UTF-16 offsets for emoji and RTL evidence without false metrics', () => {
    const source = '😀 website\n5 pages\nمرحبا';
    const exported = buildJsonExport(analyze(source));
    const pageEvidence = exported.diagnostics.find(d => d.quote?.text === '5 pages')?.quote;
    expect(pageEvidence).toEqual({ text: '5 pages', start: 11, end: 18 });
    expect(source.slice(pageEvidence!.start, pageEvidence!.end)).toBe(pageEvidence!.text);
    expect(exported.readiness).toEqual({ settled: exported.readiness.settled, total: 7, gate: 'BLOCKED' });
    expect(JSON.stringify(exported)).not.toContain('percent');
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
    expect(chatQuestions).toContain('Hi! Before I start on your website, a few quick questions:');
  });

  it('exports PDF provenance and exact evidence page references including unmapped reply quotes', () => {
    const page1 = 'Build a modern website quickly'; // [0, 30)
    const page2 = 'extra note'; // [32, 42)
    const pdfSource = `${page1}\n\n${page2}`;
    const pdfProvenance: ExtractionProvenance = {
      format: 'pdf',
      pdf: {
        pageCount: 2,
        pages: [
          { page: 1, start: 0, end: 30, hasText: true },
          { page: 2, start: 32, end: 42, hasText: true },
        ],
      },
    };

    const patched = applyPatch({
      source: pdfSource,
      reply: example2Reply,
      replyAuthor: 'client',
      declareReplyContentOwner: true,
    });
    const exported = buildJsonExport(patched.analysis, pdfProvenance);

    expect(JsonExportSchema.safeParse(exported).success).toBe(true);
    expect(exported.sourceProvenance?.format).toBe('pdf');
    expect(exported.sourceProvenance?.pageCount).toBe(2);
    expect(exported.sourceProvenance?.pages).toEqual(pdfProvenance.pdf!.pages);

    const websiteRef = exported.sourceProvenance!.evidencePages.find(r => r.quote.text === 'website');
    expect(websiteRef?.pages).toEqual([1]);

    const residuePage2Ref = exported.sourceProvenance!.evidencePages.find(r => r.quote.text === 'extra note');
    expect(residuePage2Ref?.pages).toEqual([2]);

    // Client reply quotation lies outside original PDF spans and must have pages: []
    const replyRef = exported.sourceProvenance!.evidencePages.find(r => r.quote.text === 'Need by 20 Dec');
    expect(replyRef?.pages).toEqual([]);
  });

  it('rejects tampered or invented PDF provenance and evidence page references', () => {
    const pdfSource = 'website\n\n5 pages';
    const pdfProvenance: ExtractionProvenance = {
      format: 'pdf',
      pdf: {
        pageCount: 2,
        pages: [
          { page: 1, start: 0, end: 7, hasText: true },
          { page: 2, start: 9, end: 16, hasText: true },
        ],
      },
    };
    const patched = applyPatch({
      source: pdfSource,
      reply: 'Need by 20 Dec',
      replyAuthor: 'client',
    });
    const valid = buildJsonExport(patched.analysis, pdfProvenance);

    // 1. Invented page on unmapped reply quote
    const inventedReplyPage = structuredClone(valid);
    const replyIdx = inventedReplyPage.sourceProvenance!.evidencePages.findIndex(
      r => r.quote.text === 'Need by 20 Dec',
    );
    inventedReplyPage.sourceProvenance!.evidencePages[replyIdx]!.pages = [2];
    expect(JsonExportSchema.safeParse(inventedReplyPage).success).toBe(false);

    // 2. Wrong page number for original PDF quote
    const wrongPage = structuredClone(valid);
    const websiteIdx = wrongPage.sourceProvenance!.evidencePages.findIndex(
      r => r.quote.text === 'website',
    );
    wrongPage.sourceProvenance!.evidencePages[websiteIdx]!.pages = [2];
    expect(JsonExportSchema.safeParse(wrongPage).success).toBe(false);

    // 3. Mismatched diagnosticId / quote
    const mismatchedQuote = structuredClone(valid);
    mismatchedQuote.sourceProvenance!.evidencePages[websiteIdx]!.quote.start += 1;
    mismatchedQuote.sourceProvenance!.evidencePages[websiteIdx]!.quote.end += 1;
    expect(JsonExportSchema.safeParse(mismatchedQuote).success).toBe(false);

    // 4. Missing evidence page reference for a quoted diagnostic
    const missingRef = structuredClone(valid);
    missingRef.sourceProvenance!.evidencePages.pop();
    expect(JsonExportSchema.safeParse(missingRef).success).toBe(false);

    // 5. Mismatched pageCount
    const wrongPageCount = structuredClone(valid);
    wrongPageCount.sourceProvenance!.pageCount = 3;
    expect(JsonExportSchema.safeParse(wrongPageCount).success).toBe(false);
  });

  it('exports reviewed conflict decision history and rejects tampered selected records', () => {
    const base = analyze('website. 5 pages. 8 pages.');
    const conflict = base.conflicts[0]!;
    const fivePages = conflict.evidence.find(item => item.quote.text === '5 pages')!;
    const record = {
      id: `${conflict.id}:rev-1`,
      conflictId: conflict.id,
      slot: 'pages',
      selectedDiagnosticId: fivePages.diagnosticId,
      quote: fivePages.quote,
      revision: 1,
      status: 'selected' as const,
      reviewedByUser: true as const,
    };
    const resolvedAnalysis = {
      ...base,
      brief: {
        ...base.brief,
        fields: base.brief.fields.map(field =>
          field.slot === 'pages'
            ? { slot: 'pages', status: 'settled' as const, value: fivePages.quote.text, evidenceIds: [fivePages.diagnosticId] }
            : field,
        ),
        checklist: [
          ...base.brief.checklist,
          { text: fivePages.quote.text, evidenceIds: [fivePages.diagnosticId] },
        ],
      },
      blockers: base.blockers.filter(b => b !== conflict.id),
      settled: base.settled + 1,
      decisionHistory: [record],
    };
    const exported = buildJsonExport(resolvedAnalysis);
    expect(JsonExportSchema.safeParse(exported).success).toBe(true);
    expect(exported.decisionHistory).toEqual([record]);

    const tampered = structuredClone(exported);
    tampered.decisionHistory[0]!.quote!.text = '99 pages';
    expect(JsonExportSchema.safeParse(tampered).success).toBe(false);
  });
});
