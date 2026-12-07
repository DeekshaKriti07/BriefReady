import { describe, expect, it, vi } from 'vitest';
import { ExtractionProvenanceSchema, ExtractionResultSchema } from '../../src/contract/schemas';
import { analyze } from '../../src/engine/analyze';
import { extractPdfBytes } from '../../src/extract/pdf';
import { reconstructPdfPageLayout } from '../../src/extract/pdf-layout';
import {
  buildRealPdfBytes,
  extractPdfWithLayoutPrototype,
  type RealPdfPageAdapterReport,
} from '../helpers/pdf-real-adapter';

vi.mock('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url', async () => {
  const { resolve } = await import('node:path');
  const { pathToFileURL } = await import('node:url');
  return {
    default: pathToFileURL(resolve('node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs')).href,
  };
});

function assertAccountingAndDeterminism(report: RealPdfPageAdapterReport) {
  const { pdfjsItems, layoutResult, legacyText } = report;

  // Deterministic on identical PDF.js TextItem stream
  expect(reconstructPdfPageLayout(pdfjsItems, { pageNumber: report.page })).toEqual(layoutResult);

  // Complete & disjoint partition of meaningful items (str.length > 0 || hasEOL)
  const orderedSet = new Set(layoutResult.orderedItemIndices);
  const excludedSet = new Set(layoutResult.excludedGutterItemIndices);
  expect(orderedSet.size).toBe(layoutResult.orderedItemIndices.length);
  expect(excludedSet.size).toBe(layoutResult.excludedGutterItemIndices.length);

  for (const idx of layoutResult.excludedGutterItemIndices) {
    expect(orderedSet.has(idx)).toBe(false);
    expect(/^[ ]+$/.test(pdfjsItems[idx]!.str)).toBe(true);
    expect(pdfjsItems[idx]!.width).toBeGreaterThanOrEqual(24);
  }

  let meaningfulCount = 0;
  pdfjsItems.forEach((it, idx) => {
    if (it.str.length > 0 || it.hasEOL) {
      meaningfulCount++;
      expect(orderedSet.has(idx) || excludedSet.has(idx)).toBe(true);
    } else {
      expect(orderedSet.has(idx) || excludedSet.has(idx)).toBe(false);
    }
    if (it.str.trim().length > 0) {
      expect(orderedSet.has(idx)).toBe(true);
      expect(layoutResult.text).toContain(it.str);
    }
  });
  expect(orderedSet.size + excludedSet.size).toBe(meaningfulCount);

  // Fallback and single-column pages match production extractPageText() identically
  if (layoutResult.usedFallback || layoutResult.classification === 'single-column') {
    expect(layoutResult.excludedGutterItemIndices).toEqual([]);
    expect(layoutResult.text).toBe(legacyText);
  }
}

describe('Phase 4J — real PDF.js adapter validation across actual PDF fixtures', () => {
  it('1. extracts single-column document identically to production extractPdfBytes', async () => {
    const bytes = buildRealPdfBytes([
      {
        lines: [
          'Build a modern responsive website quickly.',
          'Include 5 core pages and a contact form.',
          'Target launch is 20 December; budget is 5000 usd.',
        ],
      },
    ]);

    const legacy = await extractPdfBytes('single-col.pdf', bytes);
    const adapted = await extractPdfWithLayoutPrototype('single-col.pdf', bytes);

    assertAccountingAndDeterminism(adapted.pageReports[0]!);
    expect(adapted.pageReports[0]!.layoutResult.classification).toBe('single-column');
    expect(adapted.extractionResult.text).toBe(legacy.text);
  });

  it('2. reconstructs interleaved two-column prose from real PDF.js items while matching accounting invariants', async () => {
    const stream = [
      'BT /F1 12 Tf',
      '1 0 0 1 50 720 Tm (We want a modern website built) Tj',
      '1 0 0 1 320 720 Tm (The launch deadline is 20 Dec) Tj',
      '1 0 0 1 50 702 Tm (for our studio with 5 core pages) Tj',
      '1 0 0 1 320 702 Tm (and budget is 5000 usd total.) Tj',
      '1 0 0 1 50 684 Tm (and a contact form for inquiries.) Tj',
      '1 0 0 1 320 684 Tm (We will send text and photos.) Tj',
      'ET',
    ].join('\n');
    const bytes = buildRealPdfBytes([{ rawStream: stream }]);

    const production = await extractPdfBytes('two-col.pdf', bytes);
    const adapted = await extractPdfWithLayoutPrototype('two-col.pdf', bytes);
    const report = adapted.pageReports[0]!;

    assertAccountingAndDeterminism(report);
    expect(report.layoutResult.classification).toBe('multi-column');
    expect(report.layoutResult.usedFallback).toBe(false);
    // Real PDF.js emits wide ' ' gutter spacers between columns
    expect(report.layoutResult.excludedGutterItemIndices.length).toBeGreaterThanOrEqual(2);
    expect(report.legacyText).toContain('We want a modern website built The launch deadline is 20 Dec');
    expect(production.text).toBe(adapted.extractionResult.text);
    expect(report.layoutResult.text).toBe(
      [
        'We want a modern website built',
        'for our studio with 5 core pages',
        'and a contact form for inquiries.',
        'The launch deadline is 20 Dec',
        'and budget is 5000 usd total.',
        'We will send text and photos.',
      ].join('\n'),
    );
  });

  it('3. keeps colon-labelled key-value tables row-wise matching production output identically', async () => {
    const stream = [
      'BT /F1 12 Tf',
      '1 0 0 1 50 720 Tm (Deliverable:) Tj 1 0 0 1 240 720 Tm (Website) Tj',
      '1 0 0 1 50 702 Tm (Pages:) Tj 1 0 0 1 240 702 Tm (5 pages) Tj',
      '1 0 0 1 50 684 Tm (Deadline:) Tj 1 0 0 1 240 684 Tm (20 Dec) Tj',
      '1 0 0 1 50 666 Tm (Budget:) Tj 1 0 0 1 240 666 Tm (5000 usd) Tj',
      'ET',
    ].join('\n');
    const bytes = buildRealPdfBytes([{ rawStream: stream }]);

    const legacy = await extractPdfBytes('kv-table.pdf', bytes);
    const adapted = await extractPdfWithLayoutPrototype('kv-table.pdf', bytes);
    const report = adapted.pageReports[0]!;

    assertAccountingAndDeterminism(report);
    expect(report.layoutResult.classification).toBe('key-value-table');
    expect(adapted.extractionResult.text).toBe(legacy.text);
    expect(adapted.extractionResult.text).toBe(
      'Deliverable: Website\nPages: 5 pages\nDeadline: 20 Dec\nBudget: 5000 usd',
    );
  });

  it('4. keeps colon-less wrapped tables row-wise matching production output identically', async () => {
    const stream = [
      'BT /F1 12 Tf',
      '1 0 0 1 50 720 Tm (Deliverable) Tj 1 0 0 1 240 720 Tm (Full responsive marketing website for studio) Tj',
      '1 0 0 1 240 702 Tm (with contact form and blog) Tj',
      '1 0 0 1 50 684 Tm (Budget) Tj 1 0 0 1 240 684 Tm (5000 usd) Tj',
      'ET',
    ].join('\n');
    const bytes = buildRealPdfBytes([{ rawStream: stream }]);

    const legacy = await extractPdfBytes('wrapped-table.pdf', bytes);
    const adapted = await extractPdfWithLayoutPrototype('wrapped-table.pdf', bytes);
    const report = adapted.pageReports[0]!;

    assertAccountingAndDeterminism(report);
    expect(report.layoutResult.classification).toBe('key-value-table');
    expect(adapted.extractionResult.text).toBe(legacy.text);
  });

  it('5. produces identical table output standalone vs mixed with full-width heading and two-column prose', async () => {
    const tableOps = [
      '1 0 0 1 50 760 Tm (Deliverable:) Tj 1 0 0 1 200 760 Tm (Website) Tj',
      '1 0 0 1 50 742 Tm (Budget:) Tj 1 0 0 1 200 742 Tm (5000 usd) Tj',
    ];
    const mixedOps = [
      ...tableOps,
      '1 0 0 1 50 710 Tm (DETAILED PROJECT SCOPE AND TIMELINE NOTES) Tj',
      '1 0 0 1 50 680 Tm (We want a modern website built) Tj 1 0 0 1 320 680 Tm (The launch deadline is 20 Dec) Tj',
      '1 0 0 1 50 662 Tm (with five pages and a blog.) Tj 1 0 0 1 320 662 Tm (We will send text and photos.) Tj',
    ];

    const standalonePdf = buildRealPdfBytes([{ rawStream: `BT /F1 12 Tf\n${tableOps.join('\n')}\nET` }]);
    const mixedPdf = buildRealPdfBytes([{ rawStream: `BT /F1 12 Tf\n${mixedOps.join('\n')}\nET` }]);

    const standalone = await extractPdfWithLayoutPrototype('table-only.pdf', standalonePdf);
    const mixed = await extractPdfWithLayoutPrototype('mixed.pdf', mixedPdf);

    assertAccountingAndDeterminism(standalone.pageReports[0]!);
    assertAccountingAndDeterminism(mixed.pageReports[0]!);

    expect(standalone.pageReports[0]!.layoutResult.classification).toBe('key-value-table');
    expect(mixed.pageReports[0]!.layoutResult.classification).toBe('multi-column');
    expect(
      mixed.extractionResult.text.startsWith(
        `${standalone.extractionResult.text}\nDETAILED PROJECT SCOPE AND TIMELINE NOTES\n`,
      ),
    ).toBe(true);
    expect(mixed.extractionResult.text).toBe(
      [
        'Deliverable: Website',
        'Budget: 5000 usd',
        'DETAILED PROJECT SCOPE AND TIMELINE NOTES',
        'We want a modern website built',
        'with five pages and a blog.',
        'The launch deadline is 20 Dec',
        'We will send text and photos.',
      ].join('\n'),
    );
  });

  it('6. reconstructs full-width header, two-column prose body, and full-width footer cleanly', async () => {
    const stream = [
      'BT /F1 12 Tf',
      '1 0 0 1 50 760 Tm (CLIENT WEBSITE BRIEF AND CONFIDENTIAL REQUEST HEADER) Tj',
      '1 0 0 1 50 720 Tm (We need a modern website built) Tj 1 0 0 1 320 720 Tm (Target launch date is 20 Dec) Tj',
      '1 0 0 1 50 702 Tm (with 5 core pages and blog.) Tj 1 0 0 1 320 702 Tm (and budget cap is 5000 usd.) Tj',
      '1 0 0 1 50 50 Tm (Page 1 of 1 - Generated locally for client review) Tj',
      'ET',
    ].join('\n');
    const bytes = buildRealPdfBytes([{ rawStream: stream }]);
    const adapted = await extractPdfWithLayoutPrototype('header-footer.pdf', bytes);
    const report = adapted.pageReports[0]!;

    assertAccountingAndDeterminism(report);
    expect(report.layoutResult.classification).toBe('multi-column');
    expect(report.layoutResult.text).toBe(
      [
        'CLIENT WEBSITE BRIEF AND CONFIDENTIAL REQUEST HEADER',
        'We need a modern website built',
        'with 5 core pages and blog.',
        'Target launch date is 20 Dec',
        'and budget cap is 5000 usd.',
        'Page 1 of 1 - Generated locally for client review',
      ].join('\n'),
    );
  });

  it('7. handles multiple regions with disjoint gutters independently in real PDF.js items', async () => {
    const stream = [
      'BT /F1 12 Tf',
      // Upper table band: narrow left column -> right column at x=190
      '1 0 0 1 50 760 Tm (Scope:) Tj 1 0 0 1 190 760 Tm (Website) Tj',
      '1 0 0 1 50 742 Tm (Cost:) Tj 1 0 0 1 190 742 Tm (5000 usd) Tj',
      '1 0 0 1 50 710 Tm (SECTION TWO - TWO COLUMN DETAILS AND DELIVERY PLAN) Tj',
      // Lower prose band: wide left column ending ~225 -> right column at x=310 (disjoint from x=190)
      '1 0 0 1 50 680 Tm (We want a responsive layout built) Tj 1 0 0 1 310 680 Tm (Deadline is 20 December.) Tj',
      '1 0 0 1 50 662 Tm (for desktop and mobile screens.) Tj 1 0 0 1 310 662 Tm (All assets arrive Monday.) Tj',
      'ET',
    ].join('\n');
    const bytes = buildRealPdfBytes([{ rawStream: stream }]);
    const adapted = await extractPdfWithLayoutPrototype('multi-gutter.pdf', bytes);
    const report = adapted.pageReports[0]!;

    assertAccountingAndDeterminism(report);
    expect(report.layoutResult.classification).toBe('multi-column');
    expect(report.layoutResult.text).toBe(
      [
        'Scope: Website',
        'Cost: 5000 usd',
        'SECTION TWO - TWO COLUMN DETAILS AND DELIVERY PLAN',
        'We want a responsive layout built',
        'for desktop and mobile screens.',
        'Deadline is 20 December.',
        'All assets arrive Monday.',
      ].join('\n'),
    );
  });

  it('8. validates multi-page UTF-16 spans, blank page handling, supplementary emoji, schema, provenance, and analyze() quote offsets', async () => {
    const page1Stream = [
      'BT /F1 12 Tf',
      '1 0 0 1 50 720 Tm (We want a modern website built) Tj 1 0 0 1 320 720 Tm (Deadline is 20 Dec 2026) Tj',
      '1 0 0 1 50 702 Tm (with 5 core pages for clients.) Tj 1 0 0 1 320 702 Tm (Budget is 5000 usd total.) Tj',
      'ET',
    ].join('\n');
    const page2Blank = 'q 100 0 0 100 0 0 cm Q';
    const page3Unicode = 'BT /F1 12 Tf 50 720 Tm (\\001 website \\002 caf\\003) Tj ET';

    const bytes = buildRealPdfBytes(
      [
        { rawStream: page1Stream },
        { rawStream: page2Blank },
        { rawStream: page3Unicode },
      ],
      { toUnicode: { 1: 'D83DDE00', 2: '20AC', 3: '00E9' } }, // 😀 (surrogate pair) + € + é
    );

    const adapted = await extractPdfWithLayoutPrototype('multi-page-unicode.pdf', bytes);
    const { extractionResult, provenance, pageReports } = adapted;

    pageReports.forEach(assertAccountingAndDeterminism);
    expect(ExtractionResultSchema.safeParse(extractionResult).success).toBe(true);
    expect(ExtractionProvenanceSchema.safeParse(provenance).success).toBe(true);
    expect(extractionResult.metadata.pageCount).toBe(3);

    const expectedP1 = [
      'We want a modern website built',
      'with 5 core pages for clients.',
      'Deadline is 20 Dec 2026',
      'Budget is 5000 usd total.',
    ].join('\n');
    const expectedP3 = '😀 website € café';

    expect(extractionResult.text).toBe(`${expectedP1}\n\n${expectedP3}`);
    expect(extractionResult.metadata.pages).toEqual([
      { page: 1, start: 0, end: expectedP1.length, hasText: true },
      { page: 2, start: expectedP1.length, end: expectedP1.length, hasText: false },
      {
        page: 3,
        start: expectedP1.length + 2,
        end: expectedP1.length + 2 + expectedP3.length,
        hasText: true,
      },
    ]);

    // Validate page spans never overlap and match UTF-16 slice exactly
    const pages = extractionResult.metadata.pages!;
    for (let i = 1; i < pages.length; i++) {
      expect(pages[i]!.start).toBeGreaterThanOrEqual(pages[i - 1]!.end);
    }
    expect(extractionResult.text.slice(pages[0]!.start, pages[0]!.end)).toBe(expectedP1);
    expect(extractionResult.text.slice(pages[2]!.start, pages[2]!.end)).toBe(expectedP3);
    expect(extractionResult.warnings.some(w => w.includes('Page 2'))).toBe(true);

    // Run production analyze() over reconstructed source and verify quote UTF-16 slices + provenance page lookup
    const analysis = analyze(extractionResult.text);
    const verifiedQuotes = analysis.diagnostics.flatMap(d => (d.quote ? [d.quote] : []));
    expect(verifiedQuotes.length).toBeGreaterThanOrEqual(2);
    for (const q of verifiedQuotes) {
      expect(extractionResult.text.slice(q.start, q.end)).toBe(q.text);
      const ownerPage = pages.find(p => p.hasText && q.start >= p.start && q.end <= p.end);
      expect(ownerPage).toBeDefined();
    }
    // Check UTF-16 offset after surrogate pair 😀 on page 3 (start + 3 = 'website')
    const p3Start = pages[2]!.start;
    expect(extractionResult.text.slice(p3Start, p3Start + 2)).toBe('😀');
    expect(extractionResult.text.slice(p3Start + 3, p3Start + 10)).toBe('website');
  });

  it('9. preserves letter-spaced headings verbatim while surfacing page-scoped findings', async () => {
    const stream = [
      'BT /F1 12 Tf',
      '3 Tc 1 0 0 1 50 720 Tm (WEBSITE) Tj',
      '0 Tc 1 0 0 1 50 690 Tm [(W) -250 (E) -250 (B) -900 (P) -250 (A) -250 (G) -250 (E)] TJ',
      'ET',
    ].join('\n');
    const bytes = buildRealPdfBytes([{ rawStream: stream }]);

    const legacy = await extractPdfBytes('letter-spaced.pdf', bytes);
    const adapted = await extractPdfWithLayoutPrototype('letter-spaced.pdf', bytes);
    const report = adapted.pageReports[0]!;

    assertAccountingAndDeterminism(report);
    expect(adapted.extractionResult.text).toBe(legacy.text);
    expect(adapted.extractionResult.text).toBe('W E B S I T E\nW E B P A G E');
    expect(report.layoutResult.letterSpacingFindings.length).toBeGreaterThanOrEqual(2);
    expect(report.layoutResult.letterSpacingFindings[0]!.pageNumber).toBe(1);
    expect(adapted.extractionResult.warnings.some(w => w.startsWith('Page 1, Line 1:'))).toBe(true);
  });

  it('10. falls back conservatively to stream order for rotated text and RTL-script /ToUnicode PDFs', async () => {
    const rotatedStream = [
      'BT /F1 12 Tf',
      '0 12 -12 0 300 400 Tm (DRAFT WATERMARK) Tj',
      '1 0 0 1 50 720 Tm (Build website) Tj 1 0 0 1 320 720 Tm (Deadline 20 Dec) Tj',
      'ET',
    ].join('\n');
    const rotatedBytes = buildRealPdfBytes([{ rawStream: rotatedStream }]);
    const rotatedLegacy = await extractPdfBytes('rotated.pdf', rotatedBytes);
    const rotatedAdapted = await extractPdfWithLayoutPrototype('rotated.pdf', rotatedBytes);

    assertAccountingAndDeterminism(rotatedAdapted.pageReports[0]!);
    expect(rotatedAdapted.pageReports[0]!.layoutResult.classification).toBe('ambiguous-fallback');
    expect(rotatedAdapted.pageReports[0]!.layoutResult.usedFallback).toBe(true);
    expect(rotatedAdapted.extractionResult.text).toBe(rotatedLegacy.text);

    // Real Hebrew characters via /ToUnicode CMap (PDF.js decodes them into actual Unicode Hebrew strings)
    const hebrewStream = [
      'BT /F1 12 Tf',
      '1 0 0 1 360 720 Tm (\\001\\002\\003\\004) Tj',
      '1 0 0 1 80 720 Tm (Website 20 Dec) Tj',
      'ET',
    ].join('\n');
    const hebrewBytes = buildRealPdfBytes(
      [{ rawStream: hebrewStream }],
      { toUnicode: { 1: '05E9', 2: '05DC', 3: '05D5', 4: '05DD' } }, // שלום
    );
    const hebrewLegacy = await extractPdfBytes('hebrew-rtl.pdf', hebrewBytes);
    const hebrewAdapted = await extractPdfWithLayoutPrototype('hebrew-rtl.pdf', hebrewBytes);

    assertAccountingAndDeterminism(hebrewAdapted.pageReports[0]!);
    expect(hebrewAdapted.pageReports[0]!.layoutResult.classification).toBe('ambiguous-fallback');
    expect(hebrewAdapted.pageReports[0]!.layoutResult.usedFallback).toBe(true);
    expect(hebrewAdapted.pageReports[0]!.layoutResult.fallbackReason).toMatch(/RTL/i);
    expect(hebrewAdapted.extractionResult.text).toBe(hebrewLegacy.text);
  });

  it('Section 5: compares actual PDF.js items vs legacy extractPageText vs prototype on full-width headings & footers', async () => {
    // Compare multi-item full-width headings/footers across tight font switches and out-of-order stream items
    const stream = [
      'BT',
      // Full-width heading with tight font switch inside a word ("PRO" + "JECT BRIEF OVERVIEW SECTION")
      '/F1 14 Tf 1 0 0 1 50 760 Tm (PRO) Tj /F1 12 Tf 1 0 0 1 80 760 Tm (JECT BRIEF AND FULL SCOPE OVERVIEW) Tj',
      '/F1 12 Tf 1 0 0 1 50 720 Tm (We need a website built) Tj 1 0 0 1 320 720 Tm (Deadline is 20 Dec) Tj',
      '/F1 12 Tf 1 0 0 1 50 702 Tm (with 5 pages and a blog.) Tj 1 0 0 1 320 702 Tm (Budget is 5000 usd.) Tj',
      // Full-width footer spanning past x=320 with right phrase emitted before left phrase in stream (~5.8pt gap >= 3pt)
      '/F1 12 Tf 1 0 0 1 109 50 Tm (CONFIDENTIAL CLIENT REQUEST FOOTER NOTES) Tj /F1 12 Tf 1 0 0 1 50 50 Tm (FOOTER:) Tj',
      'ET',
    ].join('\n');
    const bytes = buildRealPdfBytes([{ rawStream: stream }]);

    const production = await extractPdfBytes('heading-footer-check.pdf', bytes);
    const adapted = await extractPdfWithLayoutPrototype('heading-footer-check.pdf', bytes);
    const report = adapted.pageReports[0]!;

    assertAccountingAndDeterminism(report);
    expect(report.layoutResult.classification).toBe('multi-column');
    const headingItems = report.pdfjsItems.filter(i => Math.abs((i.transform[5] ?? 0) - 760) < 2);
    const footerItems = report.pdfjsItems.filter(i => Math.abs((i.transform[5] ?? 0) - 50) < 2);
    expect(headingItems.map(i => i.str)).toEqual(['PRO', 'JECT BRIEF AND FULL SCOPE OVERVIEW']);
    expect(footerItems.map(i => i.str)).toEqual(['CONFIDENTIAL CLIENT REQUEST FOOTER NOTES', 'FOOTER:']);

    // Tight font switch keeps "PROJECT BRIEF..." intact without spurious space (matches legacy extractPageText)
    expect(report.layoutResult.text).toContain('PROJECT BRIEF AND FULL SCOPE OVERVIEW');
    expect(report.legacyText).toContain('PROJECT BRIEF AND FULL SCOPE OVERVIEW');
    // Out-of-order full-width footer normalizes visually by tx and separates gap >= 0.25em below columns
    expect(report.legacyText).toContain('CONFIDENTIAL CLIENT REQUEST FOOTER NOTESFOOTER:');
    expect(
      report.layoutResult.text.endsWith('\nFOOTER: CONFIDENTIAL CLIENT REQUEST FOOTER NOTES'),
    ).toBe(true);
    expect(production.text).toBe(adapted.extractionResult.text);
  });
});
