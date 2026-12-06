import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import fc from 'fast-check';
import { getDocument, GlobalWorkerOptions, VerbosityLevel } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it, vi } from 'vitest';
import {
  reconstructPdfPageLayout,
  type PdfTextItem,
} from '../../src/extract/pdf-layout';

vi.mock('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url', async () => {
  const { resolve } = await import('node:path');
  const { pathToFileURL } = await import('node:url');
  return {
    default: pathToFileURL(resolve('node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs')).href,
  };
});

function item(
  str: string,
  tx: number,
  ty: number,
  width: number,
  opts: Partial<PdfTextItem> = {},
): PdfTextItem {
  return {
    str,
    dir: opts.dir ?? 'ltr',
    width,
    height: opts.height ?? (str.trim() ? 12 : 0),
    transform: opts.transform ?? [12, 0, 0, 12, tx, ty],
    fontName: opts.fontName ?? 'g_f1',
    hasEOL: opts.hasEOL ?? false,
  };
}

function makeSimplePdf(rawStream: string): Uint8Array {
  const encoder = new TextEncoder();
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /MediaBox [0 0 612 792] /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${rawStream.length} >>\nstream\n${rawStream}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offs = [0];
  for (let i = 0; i < objs.length; i++) {
    offs.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offs.length; i++) {
    pdf += `${String(offs[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return encoder.encode(pdf);
}

describe('Phase 4B conservative PDF layout reconstruction prototype', () => {
  it('reconstructs two-column prose from interleaved stream order and preserves item indices', async () => {
    // Also exercise real PDF.js getTextContent() output on a multi-column prose page
    GlobalWorkerOptions.workerSrc = pathToFileURL(
      resolve('node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs'),
    ).href;
    const stream = [
      'BT /F1 12 Tf',
      '1 0 0 1 50 720 Tm (We need a modern website built) Tj',
      '1 0 0 1 320 720 Tm (The launch deadline is 20 Dec) Tj',
      '1 0 0 1 50 702 Tm (for our studio with five pages) Tj',
      '1 0 0 1 320 702 Tm (and we will send text and photos) Tj',
      '1 0 0 1 50 684 Tm (and a contact form for clients.) Tj',
      '1 0 0 1 320 684 Tm (before development starts on site.) Tj',
      'ET',
    ].join('\n');
    const task = getDocument({ data: makeSimplePdf(stream), verbosity: VerbosityLevel.ERRORS, useWorkerFetch: false });
    const doc = await task.promise;
    const page = await doc.getPage(1);
    const content = await page.getTextContent();
    await task.destroy();

    const pdfItems: PdfTextItem[] = content.items.flatMap(x =>
      'str' in x ? [{ ...x, transform: x.transform.map(Number) }] : [],
    );
    const result = reconstructPdfPageLayout(pdfItems);

    expect(result.classification).toBe('multi-column');
    expect(result.usedFallback).toBe(false);
    expect(result.gutter).toBeDefined();
    expect(result.gutter!.right).toBeGreaterThan(result.gutter!.left);
    expect(result.text).toBe(
      [
        'We need a modern website built',
        'for our studio with five pages',
        'and a contact form for clients.',
        'The launch deadline is 20 Dec',
        'and we will send text and photos',
        'before development starts on site.',
      ].join('\n'),
    );
    expect(result.orderedItemIndices.length).toBe(6);
    // Repeated runs are strictly deterministic
    expect(reconstructPdfPageLayout(pdfItems)).toEqual(result);
  });

  it('preserves ordinary single-column paragraphs verbatim', () => {
    const items: PdfTextItem[] = [
      item('Build a modern website quickly.', 50, 720, 180, { hasEOL: true }),
      item('Include 5 pages and a contact form.', 50, 702, 200, { hasEOL: true }),
      item('Need launch by 20 Dec.', 50, 684, 140),
    ];
    const result = reconstructPdfPageLayout(items);

    expect(result.classification).toBe('single-column');
    expect(result.usedFallback).toBe(false);
    expect(result.orderedItemIndices).toEqual([0, 1, 2]);
    expect(result.text).toBe(
      'Build a modern website quickly.\nInclude 5 pages and a contact form.\nNeed launch by 20 Dec.',
    );
  });

  it('preserves row-wise ordering for two-column key-value tables (with and without colons)', () => {
    const withColons: PdfTextItem[] = [
      item('Deliverable:', 50, 720, 65),
      item(' ', 115, 720, 125, { height: 0 }),
      item('Website', 240, 720, 45, { hasEOL: true }),
      item('Pages:', 50, 702, 38),
      item(' ', 88, 702, 152, { height: 0 }),
      item('5 pages', 240, 702, 42, { hasEOL: true }),
      item('Deadline:', 50, 684, 52),
      item(' ', 102, 684, 138, { height: 0 }),
      item('20 Dec', 240, 684, 40, { hasEOL: true }),
      item('Budget:', 50, 666, 44),
      item(' ', 94, 666, 146, { height: 0 }),
      item('5000 usd', 240, 666, 52),
    ];

    const resColons = reconstructPdfPageLayout(withColons);
    expect(resColons.classification).toBe('key-value-table');
    expect(resColons.usedFallback).toBe(true);
    expect(resColons.text).toBe(
      'Deliverable: Website\nPages: 5 pages\nDeadline: 20 Dec\nBudget: 5000 usd',
    );

    const withoutColons: PdfTextItem[] = [
      item('Deliverable', 50, 720, 62),
      item(' ', 112, 720, 128, { height: 0 }),
      item('Website', 240, 720, 45, { hasEOL: true }),
      item('Pages', 50, 702, 35),
      item(' ', 85, 702, 155, { height: 0 }),
      item('5 pages', 240, 702, 42),
    ];

    const resNoColons = reconstructPdfPageLayout(withoutColons);
    expect(resNoColons.classification).toBe('key-value-table');
    expect(resNoColons.usedFallback).toBe(true);
    expect(resNoColons.text).toBe('Deliverable Website\nPages 5 pages');
  });

  it('keeps full-width headings above reconstructed columns', () => {
    const items: PdfTextItem[] = [
      item('CLIENT WEBSITE PROJECT BRIEF AND SCOPE OVERVIEW', 50, 760, 360, { hasEOL: true }),
      item('We want a modern website built', 50, 720, 175),
      item(' ', 225, 720, 95, { height: 0 }),
      item('The launch deadline is 20 Dec', 320, 720, 170, { hasEOL: true }),
      item('for our studio with five pages.', 50, 702, 175),
      item(' ', 225, 702, 95, { height: 0 }),
      item('We will send all text and photos.', 320, 702, 180),
    ];

    const result = reconstructPdfPageLayout(items);
    expect(result.classification).toBe('multi-column');
    expect(result.usedFallback).toBe(false);
    expect(result.text).toBe(
      [
        'CLIENT WEBSITE PROJECT BRIEF AND SCOPE OVERVIEW',
        'We want a modern website built',
        'for our studio with five pages.',
        'The launch deadline is 20 Dec',
        'We will send all text and photos.',
      ].join('\n'),
    );
    expect(result.orderedItemIndices).toEqual([0, 1, 4, 3, 6]);
  });

  it('falls back to stream order for irregular multi-column tables', () => {
    const items: PdfTextItem[] = [
      item('Phase', 50, 720, 35),
      item(' ', 85, 720, 95, { height: 0 }),
      item('Scope', 180, 720, 35),
      item(' ', 215, 720, 125, { height: 0 }),
      item('Due Date', 340, 720, 50, { hasEOL: true }),
      item('Design', 50, 702, 40),
      item(' ', 90, 702, 250, { height: 0 }),
      item('20 Dec', 340, 702, 40),
    ];

    const result = reconstructPdfPageLayout(items);
    expect(result.classification).toBe('ambiguous-fallback');
    expect(result.usedFallback).toBe(true);
    expect(result.text).toBe('Phase Scope Due Date\nDesign 20 Dec');
  });

  it('falls back to stream order for rotated text', () => {
    const items: PdfTextItem[] = [
      item('DRAFT WATERMARK', 300, 400, 120, {
        transform: [0, 12, -12, 0, 300, 400],
        hasEOL: true,
      }),
      item('Build a website', 50, 720, 90),
    ];

    const result = reconstructPdfPageLayout(items);
    expect(result.classification).toBe('ambiguous-fallback');
    expect(result.usedFallback).toBe(true);
    expect(result.fallbackReason).toMatch(/Rotated/i);
    expect(result.text).toBe('DRAFT WATERMARK\nBuild a website');
  });

  it('falls back to stream order for vertical text', () => {
    const items: PdfTextItem[] = [
      item('SIDEBAR', 30, 600, 12, { dir: 'ttb', hasEOL: true }),
      item('Build a website', 80, 720, 90),
    ];

    const result = reconstructPdfPageLayout(items);
    expect(result.classification).toBe('ambiguous-fallback');
    expect(result.usedFallback).toBe(true);
    expect(result.fallbackReason).toMatch(/Vertical/i);
    expect(result.text).toBe('SIDEBAR\nBuild a website');
  });

  it('falls back to stream order when gutters are ambiguous or staggered', () => {
    const items: PdfTextItem[] = [
      item('Left column block one', 50, 720, 110),
      item(' ', 160, 720, 80, { height: 0 }),
      item('Right column block one', 240, 720, 120, { hasEOL: true }),
      // Row 2 left segment extends past Row 1 rightStart (disjoint gutters)
      item('Very wide left column text extending right', 50, 702, 230),
      item(' ', 280, 702, 80, { height: 0 }),
      item('Far right note', 360, 702, 80),
    ];

    const result = reconstructPdfPageLayout(items);
    expect(result.classification).toBe('ambiguous-fallback');
    expect(result.usedFallback).toBe(true);
    expect(result.text).toBe(
      'Left column block one Right column block one\nVery wide left column text extending right Far right note',
    );
  });

  it('flags decorative uppercase letter spacing with a warning without modifying the text', () => {
    const items: PdfTextItem[] = [
      item('W E B S I T E', 50, 720, 72, { hasEOL: true }),
      item('W E B', 50, 690, 33),
      item(' ', 83, 690, 11, { height: 0 }),
      item('P A G E', 94, 690, 42),
    ];

    const result = reconstructPdfPageLayout(items);
    expect(result.letterSpacingFindings.length).toBeGreaterThanOrEqual(2);
    expect(result.warnings.length).toBeGreaterThanOrEqual(2);
    // Never remove spaces from text
    expect(result.text).toBe('W E B S I T E\nW E B P A G E');
  });

  it('never false-positives on genuine short words ("I am", "A B") or single-letter/numbered list markers', () => {
    const items: PdfTextItem[] = [
      item('I am asking for a website.', 50, 720, 150, { hasEOL: true }),
      item('A B option is also fine.', 50, 702, 135, { hasEOL: true }),
      item('A. Build a website', 50, 684, 100, { hasEOL: true }),
      item('B. Include 5 pages', 50, 666, 100, { hasEOL: true }),
      item('1. Launch by 20 Dec', 50, 648, 110),
    ];

    const result = reconstructPdfPageLayout(items);
    expect(result.classification).toBe('single-column');
    expect(result.letterSpacingFindings).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.text).toBe(
      'I am asking for a website.\nA B option is also fine.\nA. Build a website\nB. Include 5 pages\n1. Launch by 20 Dec',
    );
  });
});

function expectedStreamText(items: readonly PdfTextItem[]): string {
  return items
    .map(i => i.str + (i.hasEOL ? '\n' : ''))
    .join('')
    .replace(/[\r\n]+$/, '');
}

describe('Phase 4C adversarial layout validation', () => {
  it('1. rejects three-column layouts and falls back to stream order', () => {
    const items: PdfTextItem[] = [
      item('Column one line A', 50, 720, 95),
      item(' ', 145, 720, 85, { height: 0 }),
      item('Column two line A', 230, 720, 95),
      item(' ', 325, 720, 85, { height: 0 }),
      item('Column three line A', 410, 720, 105, { hasEOL: true }),
      item('Column one line B', 50, 702, 95),
      item(' ', 145, 702, 85, { height: 0 }),
      item('Column two line B', 230, 702, 95),
      item(' ', 325, 702, 85, { height: 0 }),
      item('Column three line B', 410, 702, 105),
    ];

    const result = reconstructPdfPageLayout(items);
    expect(result.classification).toBe('ambiguous-fallback');
    expect(result.usedFallback).toBe(true);
    expect(result.text).toBe(expectedStreamText(items));
  });

  it('2. handles two-column tables with wrapped right cells conservatively', () => {
    // Colon-labelled table with wrapped right cell keeps row-wise order
    const wrappedWithColon: PdfTextItem[] = [
      item('Deliverable:', 50, 720, 65),
      item(' ', 115, 720, 125, { height: 0 }),
      item('Marketing website with blog', 240, 720, 150, { hasEOL: true }),
      item('and client inquiry portal', 240, 702, 135, { hasEOL: true }),
      item('Budget:', 50, 684, 44),
      item(' ', 94, 684, 146, { height: 0 }),
      item('5000 usd', 240, 684, 52),
    ];

    const resColon = reconstructPdfPageLayout(wrappedWithColon);
    expect(resColon.classification).toBe('key-value-table');
    expect(resColon.usedFallback).toBe(true);
    expect(resColon.text).toBe(expectedStreamText(wrappedWithColon));

    // Defect 1 fix: colon-less wrapped table with long first-row value stays row-wise
    const wrappedNoColon: PdfTextItem[] = [
      item('Deliverable', 50, 720, 62),
      item(' ', 112, 720, 128, { height: 0 }),
      item('Full responsive marketing website for studio', 240, 720, 220, { hasEOL: true }),
      item('with contact form and blog', 240, 702, 140, { hasEOL: true }),
      item('Budget', 50, 684, 40),
      item(' ', 90, 684, 150, { height: 0 }),
      item('5000 usd', 240, 684, 52),
    ];
    const resNoColon = reconstructPdfPageLayout(wrappedNoColon);
    expect(resNoColon.classification).toBe('key-value-table');
    expect(resNoColon.usedFallback).toBe(true);
    expect(resNoColon.text).toBe(expectedStreamText(wrappedNoColon));
  });

  it('3. handles different font sizes on the same baseline and documents vertical-centering split boundary', () => {
    const sameBaselineWithSpace: PdfTextItem[] = [
      item('SCOPE:', 50, 720, 75, { height: 24, transform: [24, 0, 0, 24, 50, 720] }),
      item(' ', 125, 720, 7, { height: 0 }),
      item('Build a modern website quickly', 132, 720.5, 140, { height: 10, transform: [10, 0, 0, 10, 132, 720.5] }),
    ];
    const resSame = reconstructPdfPageLayout(sameBaselineWithSpace);
    expect(resSame.classification).toBe('single-column');
    expect(resSame.text).toBe('SCOPE: Build a modern website quickly');
    expect(resSame.orderedItemIndices).toEqual([0, 1, 2]);

    // Delta 4pt > 0.35 * 10 = 3.5pt splits vertically centered small text onto its own line
    const centeredSmallText: PdfTextItem[] = [
      item('SCOPE:', 50, 720, 75, { height: 24, transform: [24, 0, 0, 24, 50, 720], hasEOL: false }),
      item('Build a modern website', 132, 724, 110, { height: 10, transform: [10, 0, 0, 10, 132, 724] }),
    ];
    const resCentered = reconstructPdfPageLayout(centeredSmallText);
    expect(resCentered.classification).toBe('single-column');
    expect(resCentered.orderedItemIndices).toEqual([0, 1]);
  });

  it('4. stays stable across slight baseline variations within tolerance', () => {
    const items: PdfTextItem[] = [
      item('We want a modern website built', 50, 720.8, 175),
      item(' ', 225, 720.2, 95, { height: 0 }),
      item('The launch deadline is 20 Dec', 320, 719.4, 170, { hasEOL: true }),
      item('for our studio with five pages.', 50, 702.6, 175),
      item(' ', 225, 702.0, 95, { height: 0 }),
      item('We will send all text and photos.', 320, 701.2, 180),
    ];

    const result = reconstructPdfPageLayout(items);
    expect(result.classification).toBe('multi-column');
    expect(result.usedFallback).toBe(false);
    expect(result.text).toBe(
      [
        'We want a modern website built',
        'for our studio with five pages.',
        'The launch deadline is 20 Dec',
        'We will send all text and photos.',
      ].join('\n'),
    );
  });

  it('5. preserves full-width headers above and full-width footers below multi-column prose', () => {
    const items: PdfTextItem[] = [
      item('CLIENT WEBSITE BRIEF — CONFIDENTIAL REQUEST HEADER', 50, 760, 380, { hasEOL: true }),
      item('We want a modern website built', 50, 720, 175),
      item(' ', 225, 720, 95, { height: 0 }),
      item('The launch deadline is 20 Dec', 320, 720, 170, { hasEOL: true }),
      item('for our studio with five pages.', 50, 702, 175),
      item(' ', 225, 702, 95, { height: 0 }),
      item('We will send all text and photos.', 320, 702, 180, { hasEOL: true }),
      item('Page 1 of 2 — Prepared locally without external storage', 50, 50, 390),
    ];

    const result = reconstructPdfPageLayout(items);
    expect(result.classification).toBe('multi-column');
    expect(result.text).toBe(
      [
        'CLIENT WEBSITE BRIEF — CONFIDENTIAL REQUEST HEADER',
        'We want a modern website built',
        'for our studio with five pages.',
        'The launch deadline is 20 Dec',
        'We will send all text and photos.',
        'Page 1 of 2 — Prepared locally without external storage',
      ].join('\n'),
    );
    expect(result.orderedItemIndices).toEqual([0, 1, 4, 3, 6, 7]);
  });

  it('6. falls back conservatively to stream order for RTL text', () => {
    const items: PdfTextItem[] = [
      item('אתר אינטרנט', 360, 720, 90, { dir: 'rtl' }),
      item(' ', 240, 720, 120, { dir: 'rtl', height: 0 }),
      item('חמישה עמודים', 80, 720, 95, { dir: 'rtl', hasEOL: true }),
      item('תאריך יעד', 360, 702, 80, { dir: 'rtl' }),
      item(' ', 240, 702, 120, { dir: 'rtl', height: 0 }),
      item('עשרים בדצמבר', 80, 702, 95, { dir: 'rtl' }),
    ];

    const result = reconstructPdfPageLayout(items);
    expect(result.classification).toBe('ambiguous-fallback');
    expect(result.usedFallback).toBe(true);
    expect(result.fallbackReason).toMatch(/RTL/i);
    expect(result.text).toBe(expectedStreamText(items));
    expect(result.orderedItemIndices).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('7. preserves Unicode, combining marks, and emoji UTF-16 code units intact', () => {
    const combining = 'cafe\u0301'; // e + U+0301 COMBINING ACUTE ACCENT
    const items: PdfTextItem[] = [
      item(`😀 ${combining} website for studio`, 50, 720, 175),
      item(' ', 225, 720, 95, { height: 0 }),
      item('Budget is 5000 € due 20 Dec', 320, 720, 170, { hasEOL: true }),
      item('with 5 core pages and blog.', 50, 702, 175),
      item(' ', 225, 702, 95, { height: 0 }),
      item('We will provide all content.', 320, 702, 170),
    ];

    const result = reconstructPdfPageLayout(items);
    expect(result.classification).toBe('multi-column');
    expect(result.text).toContain(`😀 ${combining} website for studio`);
    expect(result.text).toContain('5000 €');
    expect(result.text.codePointAt(0)).toBe(0x1f600);
    expect(result.letterSpacingFindings).toEqual([]);
  });

  it('8. falls back to stream order on overlapping and duplicate items without discarding text', () => {
    const overlapping: PdfTextItem[] = [
      item('Build a modern website', 50, 720, 140),
      item('overlapping note', 110, 720, 95),
    ];
    const resOverlap = reconstructPdfPageLayout(overlapping);
    expect(resOverlap.classification).toBe('ambiguous-fallback');
    expect(resOverlap.usedFallback).toBe(true);
    expect(resOverlap.orderedItemIndices).toEqual([0, 1]);

    // Narrow single-character duplicate (fake bold shadow at identical x)
    const duplicateNarrow: PdfTextItem[] = [
      item('I', 50, 720, 3.3),
      item('I', 50, 720, 3.3),
      item('need a website', 60, 720, 80),
    ];
    const resDup = reconstructPdfPageLayout(duplicateNarrow);
    expect(resDup.classification).toBe('ambiguous-fallback');
    expect(resDup.usedFallback).toBe(true);
    expect(resDup.orderedItemIndices).toEqual([0, 1, 2]);
  });

  it('9. handles narrow two-column prose, documents ultra-narrow conservative fallback, and avoids splits on sub-threshold gaps', () => {
    const narrowProse: PdfTextItem[] = [
      item('We want a modern', 50, 720, 95),
      item(' ', 145, 720, 40, { height: 0 }),
      item('Need launch by Dec.', 185, 720, 100, { hasEOL: true }),
      item('website built for us.', 50, 702, 100),
      item(' ', 150, 702, 35, { height: 0 }),
      item('Content sent on time.', 185, 702, 105),
    ];
    const resNarrow = reconstructPdfPageLayout(narrowProse);
    expect(resNarrow.classification).toBe('multi-column');
    expect(resNarrow.text).toBe(
      'We want a modern\nwebsite built for us.\nNeed launch by Dec.\nContent sent on time.',
    );

    // Known conservative false negative: ultra-narrow 3-word-per-cell prose without colons or periods
    // is indistinguishable from a colon-less key-value table, so row-wise order is preserved.
    const ultraNarrowAmbiguous: PdfTextItem[] = [
      item('Left narrow col', 50, 720, 85),
      item(' ', 135, 720, 40, { height: 0 }),
      item('Right narrow col', 175, 720, 90, { hasEOL: true }),
      item('wraps nicely here', 50, 702, 90),
      item(' ', 140, 702, 35, { height: 0 }),
      item('continues here too', 175, 702, 95),
    ];
    const resUltraNarrow = reconstructPdfPageLayout(ultraNarrowAmbiguous);
    expect(resUltraNarrow.classification).toBe('key-value-table');
    expect(resUltraNarrow.usedFallback).toBe(true);
    expect(resUltraNarrow.text).toBe(expectedStreamText(ultraNarrowAmbiguous));

    // 14pt gap (< 24pt and < 2 * 12pt) stays single-column
    const smallGap: PdfTextItem[] = [
      item('Left phrase', 50, 720, 60),
      item(' ', 110, 720, 14, { height: 0 }),
      item('Right phrase', 124, 720, 65),
    ];
    const resSmall = reconstructPdfPageLayout(smallGap);
    expect(resSmall.classification).toBe('single-column');
    expect(resSmall.usedFallback).toBe(false);
  });

  it('10. rejects single-column text with a single or staggered unusually large gap', () => {
    const singleWideGap: PdfTextItem[] = [
      item('Deliverable:', 50, 720, 65),
      item(' ', 115, 720, 180, { height: 0 }),
      item('website', 295, 720, 45, { hasEOL: true }),
      item('Normal single column follow-up sentence.', 50, 702, 220),
    ];
    const resSingleGap = reconstructPdfPageLayout(singleWideGap);
    expect(resSingleGap.classification).toBe('ambiguous-fallback');
    expect(resSingleGap.usedFallback).toBe(true);
    expect(resSingleGap.text).toBe(expectedStreamText(singleWideGap));

    const staggeredGaps: PdfTextItem[] = [
      item('Build', 50, 720, 30),
      item(' ', 80, 720, 40, { height: 0 }),
      item('a modern website for our client', 120, 720, 175, { hasEOL: true }),
      item('Include five pages and blog', 50, 702, 150),
      item(' ', 200, 702, 50, { height: 0 }),
      item('by 20 Dec', 250, 702, 60),
    ];
    const resStaggered = reconstructPdfPageLayout(staggeredGaps);
    expect(resStaggered.classification).toBe('ambiguous-fallback');
    expect(resStaggered.usedFallback).toBe(true);
    expect(resStaggered.text).toBe(expectedStreamText(staggeredGaps));
  });
});

describe('Phase 4C property-based invariants', () => {
  const safeWord = fc.constantFrom(
    'website',
    'modern',
    'pages',
    'deadline',
    'budget',
    'client',
    'studio',
    'contact',
    'design',
    '😀',
    'café\u0301',
  );

  const generatedPageArb = fc
    .record({
      mode: fc.constantFrom('single', 'two-col', 'kv-table', 'rotated', 'rtl', 'three-col'),
      lines: fc.array(fc.array(safeWord, { minLength: 2, maxLength: 5 }), { minLength: 2, maxLength: 5 }),
      yJitter: fc.array(fc.double({ min: -1.5, max: 1.5, noNaN: true }), { minLength: 5, maxLength: 5 }),
    })
    .map(({ mode, lines, yJitter }) => {
      const items: PdfTextItem[] = [];
      lines.forEach((words, rowIdx) => {
        const y = 720 - rowIdx * 20 + (yJitter[rowIdx] ?? 0);
        const text = words.join(' ');
        if (mode === 'single') {
          items.push(item(text, 50, y, text.length * 6, { hasEOL: rowIdx < lines.length - 1 }));
        } else if (mode === 'two-col') {
          const left = `Left ${text} and extra context`;
          const right = `Right ${text} with more details`;
          items.push(item(left, 50, y, 165));
          items.push(item(' ', 215, y, 105, { height: 0 }));
          items.push(item(right, 320, y, 175, { hasEOL: rowIdx < lines.length - 1 }));
        } else if (mode === 'kv-table') {
          items.push(item(`Field${rowIdx}:`, 50, y, 55));
          items.push(item(' ', 105, y, 135, { height: 0 }));
          items.push(item(words.slice(0, 2).join(' '), 240, y, 75, { hasEOL: rowIdx < lines.length - 1 }));
        } else if (mode === 'three-col') {
          items.push(item(words[0]!, 50, y, 45));
          items.push(item(' ', 95, y, 85, { height: 0 }));
          items.push(item(words[1]!, 180, y, 45));
          items.push(item(' ', 225, y, 95, { height: 0 }));
          items.push(item(words.slice(2).join(' ') || 'end', 320, y, 60, { hasEOL: rowIdx < lines.length - 1 }));
        } else if (mode === 'rotated') {
          items.push(
            item(text, 50, y, text.length * 6, {
              transform: [0, 12, -12, 0, 50, y],
              hasEOL: rowIdx < lines.length - 1,
            }),
          );
        } else {
          items.push(item(text, 50, y, text.length * 6, { dir: 'rtl', hasEOL: rowIdx < lines.length - 1 }));
        }
      });
      return { mode, items };
    });

  it('satisfies determinism, unique non-space item mapping, zero silent drops, and stream-order fallback (80 cases)', () => {
    fc.assert(
      fc.property(generatedPageArb, ({ mode, items }) => {
        const first = reconstructPdfPageLayout(items);
        const second = reconstructPdfPageLayout(items);

        // 1. Determinism
        expect(first).toEqual(second);

        // 2. Valid, duplicate-free orderedItemIndices containing every non-whitespace item exactly once
        const seen = new Set<number>();
        for (const idx of first.orderedItemIndices) {
          expect(idx).toBeGreaterThanOrEqual(0);
          expect(idx).toBeLessThan(items.length);
          expect(seen.has(idx)).toBe(false);
          seen.add(idx);
        }
        items.forEach((it, idx) => {
          if (it.str.trim().length > 0) {
            expect(seen.has(idx)).toBe(true);
            // 3. Reconstructed text contains every non-whitespace original item string intact
            expect(first.text).toContain(it.str);
          }
        });

        // 4. Fallback and single-column modes preserve exact original stream order
        if (first.usedFallback || first.classification === 'single-column') {
          expect(first.text).toBe(expectedStreamText(items));
          for (let i = 1; i < first.orderedItemIndices.length; i++) {
            expect(first.orderedItemIndices[i]!).toBeGreaterThan(first.orderedItemIndices[i - 1]!);
          }
        }

        if (mode === 'two-col') {
          expect(first.classification).toBe('multi-column');
          expect(first.usedFallback).toBe(false);
        }
        if (mode === 'kv-table') {
          expect(first.classification).toBe('key-value-table');
          expect(first.usedFallback).toBe(true);
        }
        if (mode === 'three-col' || mode === 'rotated' || mode === 'rtl') {
          expect(first.classification).toBe('ambiguous-fallback');
          expect(first.usedFallback).toBe(true);
        }
      }),
      { seed: 20261206, numRuns: 80 },
    );
  });

  it('never alters source text when detecting or skipping letter spacing (50 cases)', () => {
    const letter = fc.constantFrom('W', 'E', 'B', 'S', 'I', 'T', 'E', 'P', 'A', 'G');
    const spacedRun = fc.array(letter, { minLength: 4, maxLength: 8 }).map(chars => chars.join(' '));
    const safeProse = fc.constantFrom(
      'I am building a website',
      'A B option is clear',
      'A. First item\nB. Second item',
      '1. Scope\n2. Budget',
    );

    fc.assert(
      fc.property(fc.oneof(spacedRun, safeProse), text => {
        const items = text.split('\n').map((line, i, arr) =>
          item(line, 50, 720 - i * 18, line.length * 6, { hasEOL: i < arr.length - 1 }),
        );
        const result = reconstructPdfPageLayout(items);
        expect(result.text).toBe(text);
      }),
      { seed: 20261207, numRuns: 50 },
    );
  });

  it('remains stable under baseline and horizontal coordinate perturbations within bounds (50 cases)', () => {
    fc.assert(
      fc.property(
        fc.array(fc.double({ min: -1.5, max: 1.5, noNaN: true }), { minLength: 6, maxLength: 6 }),
        fc.array(fc.double({ min: -5, max: 5, noNaN: true }), { minLength: 6, maxLength: 6 }),
        (dy, dx) => {
          const items: PdfTextItem[] = [
            item('We want a modern website built', 50 + dx[0]!, 720 + dy[0]!, 165),
            item('The launch deadline is 20 Dec', 320 + dx[1]!, 720 + dy[1]!, 165, { hasEOL: true }),
            item('for our studio with five pages', 50 + dx[2]!, 700 + dy[2]!, 165),
            item('and we will send all content', 320 + dx[3]!, 700 + dy[3]!, 165, { hasEOL: true }),
            item('before work starts on Monday.', 50 + dx[4]!, 680 + dy[4]!, 165),
            item('Budget is 5000 usd total.', 320 + dx[5]!, 680 + dy[5]!, 150),
          ];
          const result = reconstructPdfPageLayout(items);
          expect(result.classification).toBe('multi-column');
          expect(result.usedFallback).toBe(false);
          expect(result.orderedItemIndices).toEqual([0, 2, 4, 1, 3, 5]);
        },
      ),
      { seed: 20261208, numRuns: 50 },
    );
  });
});

describe('Phase 4E Defect 1 — wrapped tables vs uneven prose & mixed regions', () => {
  it('keeps multi-row colon-less wrapped tables in row-wise key-value order', () => {
    const items: PdfTextItem[] = [
      item('Deliverable', 50, 720, 62),
      item(' ', 112, 720, 128, { height: 0 }),
      item('Full responsive marketing website for studio', 240, 720, 220, { hasEOL: true }),
      item('with contact form and blog', 240, 702, 140, { hasEOL: true }),
      item('Timeline', 50, 684, 48),
      item(' ', 98, 684, 142, { height: 0 }),
      item('Launch target is 20 Dec after final review', 240, 684, 210, { hasEOL: true }),
      item('and full content signoff', 240, 666, 130, { hasEOL: true }),
      item('Budget', 50, 648, 40),
      item(' ', 90, 648, 150, { height: 0 }),
      item('5000 usd', 240, 648, 52),
    ];

    const result = reconstructPdfPageLayout(items);
    expect(result.classification).toBe('key-value-table');
    expect(result.usedFallback).toBe(true);
    expect(result.text).toBe(expectedStreamText(items));
  });

  it('reconstructs trailing-wrapped colon-less key-value table row-wise', () => {
    const items: PdfTextItem[] = [
      item('Budget', 50, 720, 40),
      item(' ', 90, 720, 150, { height: 0 }),
      item('5000 usd', 240, 720, 52, { hasEOL: true }),
      item('Deliverable', 50, 702, 62),
      item(' ', 112, 702, 128, { height: 0 }),
      item('Full responsive marketing website for studio', 240, 702, 220, { hasEOL: true }),
      item('with contact form and blog', 240, 684, 140),
    ];

    const result = reconstructPdfPageLayout(items);
    expect(result.classification).toBe('key-value-table');
    expect(result.usedFallback).toBe(true);
    expect(result.text).toBe(expectedStreamText(items));
  });

  it('reconstructs two-column prose with short lines and uneven column lengths', () => {
    // Left column has 2 lines, right column has 3 lines; left lines are sentence-like prose (not short labels)
    const unevenRightLonger: PdfTextItem[] = [
      item('We want a modern website built.', 50, 720, 165),
      item(' ', 215, 720, 95, { height: 0 }),
      item('The launch deadline is 20 Dec.', 310, 720, 165, { hasEOL: true }),
      item('Include 5 core pages and blog.', 50, 702, 165),
      item(' ', 215, 702, 95, { height: 0 }),
      item('We will send all text and photos', 310, 702, 170, { hasEOL: true }),
      item('before development starts next week.', 310, 684, 185),
    ];

    const resRightLonger = reconstructPdfPageLayout(unevenRightLonger);
    expect(resRightLonger.classification).toBe('multi-column');
    expect(resRightLonger.usedFallback).toBe(false);
    expect(resRightLonger.text).toBe(
      [
        'We want a modern website built.',
        'Include 5 core pages and blog.',
        'The launch deadline is 20 Dec.',
        'We will send all text and photos',
        'before development starts next week.',
      ].join('\n'),
    );

    // Left column has 3 lines, right column has 2 lines
    const unevenLeftLonger: PdfTextItem[] = [
      item('We want a modern website built', 50, 720, 165),
      item(' ', 215, 720, 95, { height: 0 }),
      item('Launch deadline is 20 Dec.', 310, 720, 150, { hasEOL: true }),
      item('with 5 pages and a contact form', 50, 702, 165),
      item(' ', 215, 702, 95, { height: 0 }),
      item('Content sent before Friday.', 310, 702, 150, { hasEOL: true }),
      item('and a blog for client updates.', 50, 684, 160),
    ];

    const resLeftLonger = reconstructPdfPageLayout(unevenLeftLonger);
    expect(resLeftLonger.classification).toBe('multi-column');
    expect(resLeftLonger.usedFallback).toBe(false);
    expect(resLeftLonger.text).toBe(
      [
        'We want a modern website built',
        'with 5 pages and a contact form',
        'and a blog for client updates.',
        'Launch deadline is 20 Dec.',
        'Content sent before Friday.',
      ].join('\n'),
    );
  });

  it('handles separated mixed table and prose regions while falling back on unseparated mixed bands', () => {
    // Separated by a full-width heading: table band stays row-wise, prose band reconstructs columns
    const separatedMixed: PdfTextItem[] = [
      item('Deliverable:', 50, 760, 65),
      item(' ', 115, 760, 165, { height: 0 }),
      item('Website', 280, 760, 45, { hasEOL: true }),
      item('Budget:', 50, 742, 44),
      item(' ', 94, 742, 186, { height: 0 }),
      item('5000 usd', 280, 742, 52, { hasEOL: true }),
      item('DETAILED PROJECT SCOPE AND TIMELINE NOTES', 50, 710, 360, { hasEOL: true }),
      item('We want a modern website built', 50, 680, 165),
      item(' ', 215, 680, 95, { height: 0 }),
      item('The launch deadline is 20 Dec.', 310, 680, 165, { hasEOL: true }),
      item('with 5 core pages and a blog.', 50, 662, 160),
      item(' ', 210, 662, 100, { height: 0 }),
      item('We will send all text and photos.', 310, 662, 175),
    ];

    const resSep = reconstructPdfPageLayout(separatedMixed);
    expect(resSep.classification).toBe('multi-column');
    expect(resSep.usedFallback).toBe(false);
    expect(resSep.text).toBe(
      [
        'Deliverable: Website',
        'Budget: 5000 usd',
        'DETAILED PROJECT SCOPE AND TIMELINE NOTES',
        'We want a modern website built',
        'with 5 core pages and a blog.',
        'The launch deadline is 20 Dec.',
        'We will send all text and photos.',
      ].join('\n'),
    );

    // Unseparated mixed band (1 colon row + prose rows with interleaved right-only line) -> ambiguous-fallback
    const unseparatedMixed: PdfTextItem[] = [
      item('Deliverable:', 50, 720, 65),
      item(' ', 115, 720, 165, { height: 0 }),
      item('Marketing website with blog', 280, 720, 150, { hasEOL: true }),
      item('We want a modern website built for our studio.', 50, 702, 210),
      item(' ', 260, 702, 20, { height: 0 }), // 20pt < 24pt, wait: force wide gap
    ];
    unseparatedMixed[4] = item(' ', 260, 702, 40, { height: 0 });
    unseparatedMixed.push(
      item('Launch on 20 Dec.', 300, 702, 100, { hasEOL: true }),
      item('Additional right-only continuation note.', 300, 684, 190, { hasEOL: true }),
      item('Final left prose sentence with details.', 50, 666, 200),
      item(' ', 250, 666, 50, { height: 0 }),
      item('Final right note.', 300, 666, 90),
    );
    const resUnsep = reconstructPdfPageLayout(unseparatedMixed);
    expect(resUnsep.classification).toBe('ambiguous-fallback');
    expect(resUnsep.usedFallback).toBe(true);
    expect(resUnsep.text).toBe(expectedStreamText(unseparatedMixed));
  });
});

describe('Phase 4E Defect 2 — intra-column whitespace and empty-EOL preservation', () => {
  it('preserves multiple intra-column synthetic spaces without introducing duplicate spaces', () => {
    const items: PdfTextItem[] = [
      item('We', 50, 720, 16),
      item(' ', 66, 720, 4, { height: 0 }),
      item(' ', 70, 720, 4, { height: 0 }),
      item('want', 74, 720, 26),
      item(' ', 100, 720, 4, { height: 0 }),
      item('a website built.', 104, 720, 85),
      item(' ', 189, 720, 121, { height: 0 }), // confirmed gutter spacer (width 121)
      item('Need', 310, 720, 28),
      item(' ', 338, 720, 4, { height: 0 }),
      item(' ', 342, 720, 4, { height: 0 }),
      item('by 20 Dec.', 346, 720, 60, { hasEOL: true }),
      item('Include 5 core pages and blog.', 50, 702, 165),
      item(' ', 215, 702, 95, { height: 0 }), // confirmed gutter spacer (width 95)
      item('We will send all text and photos.', 310, 702, 175),
    ];

    const result = reconstructPdfPageLayout(items);
    expect(result.classification).toBe('multi-column');
    expect(result.excludedGutterItemIndices).toEqual([6, 12]);
    // All intra-column space items (1, 2, 4, 8, 9) are retained in orderedItemIndices
    for (const idx of [0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 13]) {
      expect(result.orderedItemIndices).toContain(idx);
    }
    expect(result.text).toBe(
      [
        'We  want a website built.',
        'Include 5 core pages and blog.',
        'Need  by 20 Dec.',
        'We will send all text and photos.',
      ].join('\n'),
    );
  });

  it('preserves empty-EOL paragraph breaks and multiple paragraph breaks within columns', () => {
    const items: PdfTextItem[] = [
      item('CLIENT BRIEF OVERVIEW — LOCAL PROSE', 50, 760, 380, { hasEOL: true }),
      item('We want a modern website built.', 50, 720, 170),
      item(' ', 220, 720, 90, { height: 0 }),
      item('Need launch by 20 Dec.', 310, 720, 140, { hasEOL: true }),
      // Single blank line in Left column + double blank line in Right column
      item('', 50, 702, 0, { height: 0, hasEOL: true }),
      item('', 310, 702, 0, { height: 0, hasEOL: true }),
      item('', 310, 684, 0, { height: 0, hasEOL: true }),
      item('Include 5 core pages and blog.', 50, 684, 165),
      item(' ', 215, 684, 95, { height: 0 }),
      item('We will send all text and photos.', 310, 666, 175, { hasEOL: true }),
      item('Page 1 of 1 — End of client brief', 50, 50, 380),
    ];

    const result = reconstructPdfPageLayout(items);
    expect(result.classification).toBe('multi-column');
    // Both columns' blank lines (indices 4, 5, 6) are retained
    expect(result.orderedItemIndices).toContain(4);
    expect(result.orderedItemIndices).toContain(5);
    expect(result.orderedItemIndices).toContain(6);
    expect(result.text).toBe(
      [
        'CLIENT BRIEF OVERVIEW — LOCAL PROSE',
        'We want a modern website built.',
        '',
        'Include 5 core pages and blog.',
        'Need launch by 20 Dec.',
        '',
        '',
        'We will send all text and photos.',
        'Page 1 of 1 — End of client brief',
      ].join('\n'),
    );
  });

  it('preserves narrow whitespace immediately before and after a confirmed gutter spacer', () => {
    const items: PdfTextItem[] = [
      item('We want a modern website built.', 50, 720, 165),
      item(' ', 215, 720, 4, { height: 0 }), // narrow space immediately before gutter
      item(' ', 219, 720, 87, { height: 0 }), // confirmed wide gutter spacer
      item(' ', 306, 720, 4, { height: 0 }), // narrow space immediately after gutter
      item('Need launch by 20 Dec.', 310, 720, 140, { hasEOL: true }),
      item('Include 5 core pages and blog.', 50, 702, 165),
      item(' ', 215, 702, 95, { height: 0 }), // confirmed wide gutter spacer
      item('We will send all text and photos.', 310, 702, 175),
    ];

    const result = reconstructPdfPageLayout(items);
    expect(result.classification).toBe('multi-column');
    expect(result.excludedGutterItemIndices).toEqual([2, 6]);
    expect(result.orderedItemIndices).toEqual([0, 1, 5, 3, 4, 7]);
    expect(result.text).toBe(
      [
        'We want a modern website built. ',
        'Include 5 core pages and blog.',
        ' Need launch by 20 Dec.',
        'We will send all text and photos.',
      ].join('\n'),
    );
  });

  it('handles empty no-op items without hasEOL, whitespace-only lines, and gutter-ambiguous blank lines', () => {
    // Empty strings without hasEOL are no-ops; whitespace-only page stays verbatim
    const wsOnly: PdfTextItem[] = [
      item('', 50, 740, 0, { height: 0, hasEOL: false }),
      item('   ', 50, 720, 12, { hasEOL: true }),
      item('  ', 50, 702, 8, { hasEOL: false }),
    ];
    const resWs = reconstructPdfPageLayout(wsOnly);
    expect(resWs.classification).toBe('single-column');
    expect(resWs.text).toBe('   \n  ');

    // Blank line positioned inside the gutter [gutterLeft, gutterRight] triggers conservative fallback
    const ambiguousBlankInGutter: PdfTextItem[] = [
      item('We want a modern website built.', 50, 720, 165),
      item(' ', 215, 720, 95, { height: 0 }),
      item('Need launch by 20 Dec.', 310, 720, 140, { hasEOL: true }),
      item('', 260, 702, 0, { height: 0, hasEOL: true }), // ambiguous tx=260 inside gutter [215, 310]
      item('Include 5 core pages and blog.', 50, 684, 165),
      item(' ', 215, 684, 95, { height: 0 }),
      item('We will send all text and photos.', 310, 684, 175),
    ];
    const resAmbBlank = reconstructPdfPageLayout(ambiguousBlankInGutter);
    expect(resAmbBlank.classification).toBe('ambiguous-fallback');
    expect(resAmbBlank.usedFallback).toBe(true);
    expect(resAmbBlank.text).toBe(expectedStreamText(ambiguousBlankInGutter));
  });
});

describe('Phase 4E property-based guarantees across wrapped tables and intra-column whitespace', () => {
  const safeWord = fc.constantFrom('website', 'modern', 'pages', 'deadline', 'budget', 'client', 'studio');

  const phase4eArb = fc
    .record({
      kind: fc.constantFrom('wrapped-kv-no-colon', 'two-col-with-spaces-and-eol', 'uneven-prose'),
      words: fc.array(safeWord, { minLength: 6, maxLength: 8 }),
      includeBlankInLeft: fc.boolean(),
    })
    .map(({ kind, words, includeBlankInLeft }) => {
      const items: PdfTextItem[] = [];
      if (kind === 'wrapped-kv-no-colon') {
        const longValueLine1 = `${words.slice(0, 6).join(' ')} extra detail`;
        items.push(item('Deliverable', 50, 720, 62));
        items.push(item(' ', 112, 720, 128, { height: 0 }));
        items.push(item(longValueLine1, 240, 720, 220, { hasEOL: true }));
        items.push(item('continued value line', 240, 702, 120, { hasEOL: true }));
        items.push(item('Budget', 50, 684, 40));
        items.push(item(' ', 90, 684, 150, { height: 0 }));
        items.push(item('5000 usd', 240, 684, 52));
      } else if (kind === 'two-col-with-spaces-and-eol') {
        items.push(item('We', 50, 720, 16));
        items.push(item(' ', 66, 720, 4, { height: 0 }));
        items.push(item(`${words[0]} ${words[1]} website.`, 70, 720, 145));
        items.push(item(' ', 215, 720, 95, { height: 0 }));
        items.push(item(`Launch ${words[2]} ${words[3]} soon.`, 310, 720, 160, { hasEOL: true }));
        if (includeBlankInLeft) {
          items.push(item('', 50, 702, 0, { height: 0, hasEOL: true }));
        }
        items.push(item(`Include ${words[4]} and ${words[5]}.`, 50, 684, 165));
        items.push(item(' ', 215, 684, 95, { height: 0 }));
        items.push(item(`Confirm ${words[0]} before Monday.`, 310, 684, 165));
      } else {
        items.push(item(`We want a ${words[0]} ${words[1]} built.`, 50, 720, 165));
        items.push(item(' ', 215, 720, 95, { height: 0 }));
        items.push(item(`Need ${words[2]} ${words[3]} by 20 Dec.`, 310, 720, 165, { hasEOL: true }));
        items.push(item(`Include ${words[4]} and ${words[5]} pages.`, 50, 702, 165));
        items.push(item(' ', 215, 702, 95, { height: 0 }));
        items.push(item(`Send ${words[0]} text and photos`, 310, 702, 170, { hasEOL: true }));
        items.push(item(`before work starts next week.`, 310, 684, 165));
      }
      return { kind, items };
    });

  it('partitions every meaningful item across ordered and confirmed-gutter indices without dropping intra-column whitespace or EOLs (60 cases)', () => {
    fc.assert(
      fc.property(phase4eArb, ({ kind, items }) => {
        const result = reconstructPdfPageLayout(items);
        expect(result).toEqual(reconstructPdfPageLayout(items));

        // Every non-empty / EOL item is either in orderedItemIndices or excludedGutterItemIndices (never both)
        const orderedSet = new Set(result.orderedItemIndices);
        const excludedSet = new Set(result.excludedGutterItemIndices);
        expect(orderedSet.size).toBe(result.orderedItemIndices.length);
        expect(excludedSet.size).toBe(result.excludedGutterItemIndices.length);

        for (const idx of result.excludedGutterItemIndices) {
          expect(orderedSet.has(idx)).toBe(false);
          // Only confirmed whitespace-only gutter spacers may be excluded
          expect(items[idx]!.str.trim()).toBe('');
          expect(items[idx]!.width).toBeGreaterThanOrEqual(24);
        }

        items.forEach((it, idx) => {
          if (it.str.length > 0 || it.hasEOL) {
            expect(orderedSet.has(idx) || excludedSet.has(idx)).toBe(true);
          }
          if (it.str.trim().length > 0) {
            expect(orderedSet.has(idx)).toBe(true);
            expect(result.text).toContain(it.str);
          }
        });

        if (kind === 'wrapped-kv-no-colon') {
          expect(result.classification).toBe('key-value-table');
          expect(result.usedFallback).toBe(true);
          expect(result.text).toBe(expectedStreamText(items));
        } else {
          expect(result.classification).toBe('multi-column');
          expect(result.usedFallback).toBe(false);
        }
      }),
      { seed: 20261209, numRuns: 60 },
    );
  });
});

describe('Phase 4G — audit defect fixes & edge-case guarantees', () => {
  it('1. prevents silent gutter-item loss when a blank baseline has both column and in-gutter blanks', () => {
    const leftPlusGutterBlank: PdfTextItem[] = [
      item('We want a modern website built.', 50, 720, 165),
      item(' ', 215, 720, 95, { height: 0 }),
      item('Need launch by 20 Dec.', 310, 720, 140, { hasEOL: true }),
      item('', 50, 702, 0, { height: 0, hasEOL: true }),
      item('   ', 250, 702, 12, { height: 0, hasEOL: false }),
      item('Include 5 core pages and blog.', 50, 684, 165),
      item(' ', 215, 684, 95, { height: 0 }),
      item('We will send all text and photos.', 310, 684, 175),
    ];
    const resLeft = reconstructPdfPageLayout(leftPlusGutterBlank);
    expect(resLeft.classification).toBe('ambiguous-fallback');
    expect(resLeft.usedFallback).toBe(true);
    expect(resLeft.excludedGutterItemIndices).toEqual([]);
    expect(resLeft.orderedItemIndices).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(resLeft.text).toBe(expectedStreamText(leftPlusGutterBlank));

    const rightPlusGutterBlank: PdfTextItem[] = [
      item('We want a modern website built.', 50, 720, 165),
      item(' ', 215, 720, 95, { height: 0 }),
      item('Need launch by 20 Dec.', 310, 720, 140, { hasEOL: true }),
      item('   ', 250, 702, 12, { height: 0, hasEOL: false }),
      item('', 310, 702, 0, { height: 0, hasEOL: true }),
      item('Include 5 core pages and blog.', 50, 684, 165),
      item(' ', 215, 684, 95, { height: 0 }),
      item('We will send all text and photos.', 310, 684, 175),
    ];
    const resRight = reconstructPdfPageLayout(rightPlusGutterBlank);
    expect(resRight.classification).toBe('ambiguous-fallback');
    expect(resRight.usedFallback).toBe(true);
    expect(resRight.excludedGutterItemIndices).toEqual([]);
    expect(resRight.orderedItemIndices).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(resRight.text).toBe(expectedStreamText(rightPlusGutterBlank));
  });

  it('2. resolves gutters independently across regions separated by a full-width heading', () => {
    // Top table uses gutter 115-200; bottom prose uses gutter 235-310 (disjoint from table rightStart=200)
    const items: PdfTextItem[] = [
      item('Deliverable:', 50, 760, 65),
      item(' ', 115, 760, 85, { height: 0 }),
      item('Website', 200, 760, 45, { hasEOL: true }),
      item('Budget:', 50, 742, 44),
      item(' ', 94, 742, 106, { height: 0 }),
      item('5000 usd', 200, 742, 52, { hasEOL: true }),
      item('DETAILED PROJECT SCOPE AND TIMELINE NOTES', 50, 710, 360, { hasEOL: true }),
      item('We want a modern website built', 50, 680, 185),
      item(' ', 235, 680, 75, { height: 0 }),
      item('The launch deadline is 20 Dec.', 310, 680, 165, { hasEOL: true }),
      item('with 5 core pages and a blog.', 50, 662, 185),
      item(' ', 235, 662, 75, { height: 0 }),
      item('We will send all text and photos.', 310, 662, 175),
    ];

    const result = reconstructPdfPageLayout(items);
    expect(result.classification).toBe('multi-column');
    expect(result.usedFallback).toBe(false);
    expect(result.text).toBe(
      [
        'Deliverable: Website',
        'Budget: 5000 usd',
        'DETAILED PROJECT SCOPE AND TIMELINE NOTES',
        'We want a modern website built',
        'with 5 core pages and a blog.',
        'The launch deadline is 20 Dec.',
        'We will send all text and photos.',
      ].join('\n'),
    );
    expect(result.excludedGutterItemIndices).toEqual([8, 11]);
    expect(new Set([...result.orderedItemIndices, ...result.excludedGutterItemIndices]).size).toBe(items.length);
  });

  it('3. prevents colon-based table false positives on prose while keeping genuine colon tables and safe fallbacks', () => {
    // 2-row 2-column prose where left line 1 has a 4+ word colon sentence
    const twoRowProseWithColon: PdfTextItem[] = [
      item('We need the following:', 50, 720, 160),
      item(' ', 210, 720, 100, { height: 0 }),
      item('Our team will handle setup and hosting.', 310, 720, 185, { hasEOL: true }),
      item('five pages, blog, and contact form.', 50, 702, 165),
      item(' ', 215, 702, 95, { height: 0 }),
      item('All copy and photos arrive by Friday.', 310, 702, 185),
    ];
    const resTwoRow = reconstructPdfPageLayout(twoRowProseWithColon);
    expect(resTwoRow.classification).toBe('multi-column');
    expect(resTwoRow.usedFallback).toBe(false);
    expect(resTwoRow.text).toBe(
      [
        'We need the following:',
        'five pages, blog, and contact form.',
        'Our team will handle setup and hosting.',
        'All copy and photos arrive by Friday.',
      ].join('\n'),
    );

    // Multi-row prose with one 6-word colon sentence
    const multiRowProseWithOneColon: PdfTextItem[] = [
      item('Please prepare these website items before launch:', 50, 740, 200),
      item(' ', 250, 740, 70, { height: 0 }),
      item('We target a final review on 15 Dec.', 320, 740, 175, { hasEOL: true }),
      item('Five core pages plus a responsive blog layout.', 50, 722, 200),
      item(' ', 250, 722, 70, { height: 0 }),
      item('Hosting and domain access are already active.', 320, 722, 185, { hasEOL: true }),
      item('A contact form connected to our studio inbox.', 50, 704, 200),
      item(' ', 250, 704, 70, { height: 0 }),
      item('Photography will be delivered next Monday.', 320, 704, 180),
    ];
    const resMultiProse = reconstructPdfPageLayout(multiRowProseWithOneColon);
    expect(resMultiProse.classification).toBe('multi-column');
    expect(resMultiProse.usedFallback).toBe(false);

    // Genuine colon-labelled table stays key-value-table
    const genuineColonTable: PdfTextItem[] = [
      item('Deliverable:', 50, 720, 65),
      item(' ', 115, 720, 125, { height: 0 }),
      item('Responsive studio website', 240, 720, 140, { hasEOL: true }),
      item('Launch Date:', 50, 702, 70),
      item(' ', 120, 702, 120, { height: 0 }),
      item('20 December', 240, 702, 75),
    ];
    const resTable = reconstructPdfPageLayout(genuineColonTable);
    expect(resTable.classification).toBe('key-value-table');
    expect(resTable.usedFallback).toBe(true);
    expect(resTable.text).toBe(expectedStreamText(genuineColonTable));

    // Unseparated 1 short colon row + 1 prose row in same band -> ambiguous-fallback
    const mixedBandAmbiguous: PdfTextItem[] = [
      item('Scope:', 50, 720, 42),
      item(' ', 92, 720, 168, { height: 0 }),
      item('Build website', 260, 720, 75, { hasEOL: true }),
      item('We want a modern layout for our studio clients.', 50, 702, 200),
      item(' ', 250, 702, 40, { height: 0 }),
      item('Please confirm budget next week.', 290, 702, 165),
    ];
    const resAmbiguous = reconstructPdfPageLayout(mixedBandAmbiguous);
    expect(resAmbiguous.classification).toBe('ambiguous-fallback');
    expect(resAmbiguous.usedFallback).toBe(true);
    expect(resAmbiguous.text).toBe(expectedStreamText(mixedBandAmbiguous));
  });

  it('4. avoids collapsing empty-EOL paragraph breaks across baselines and end-of-page items', () => {
    // Same-baseline text with hasEOL + additional empty-EOL item falls back rather than collapsing newline
    const sameBaselineExtraEol: PdfTextItem[] = [
      item('We want a modern website.', 50, 720, 165, { hasEOL: true }),
      item('', 50, 720, 0, { height: 0, hasEOL: true }),
      item('Need launch by 20 Dec.', 310, 720, 140, { hasEOL: true }),
      item('Include 5 pages and blog.', 50, 684, 165),
      item(' ', 215, 684, 95, { height: 0 }),
      item('Content arrives Monday.', 310, 684, 140),
    ];
    const resSameBaseline = reconstructPdfPageLayout(sameBaselineExtraEol);
    expect(resSameBaseline.classification).toBe('ambiguous-fallback');
    expect(resSameBaseline.text).toBe(expectedStreamText(sameBaselineExtraEol));

    // Consecutive empty-EOL items within merge tolerance (702 and 700) fall back rather than collapsing
    const stackedCloseEmptyEol: PdfTextItem[] = [
      item('We want a modern website.', 50, 720, 165),
      item(' ', 215, 720, 95, { height: 0 }),
      item('Need launch by 20 Dec.', 310, 720, 140, { hasEOL: true }),
      item('', 50, 702, 0, { height: 0, hasEOL: true }),
      item('', 50, 700, 0, { height: 0, hasEOL: true }),
      item('Include 5 pages and blog.', 50, 684, 165),
      item(' ', 215, 684, 95, { height: 0 }),
      item('Content arrives Monday.', 310, 684, 140),
    ];
    const resStacked = reconstructPdfPageLayout(stackedCloseEmptyEol);
    expect(resStacked.classification).toBe('ambiguous-fallback');
    expect(resStacked.text).toBe(expectedStreamText(stackedCloseEmptyEol));

    // Blank empty-EOL close (2pt) to a text baseline triggers safe fallback
    const blankCloseToBaseline: PdfTextItem[] = [
      item('We want a modern website.', 50, 720, 165),
      item(' ', 215, 720, 95, { height: 0 }),
      item('Need launch by 20 Dec.', 310, 720, 140, { hasEOL: true }),
      item('', 50, 718, 0, { height: 0, hasEOL: true }),
      item('Include 5 pages and blog.', 50, 702, 165),
      item(' ', 215, 702, 95, { height: 0 }),
      item('Content arrives Monday.', 310, 702, 140),
    ];
    const resClose = reconstructPdfPageLayout(blankCloseToBaseline);
    expect(resClose.classification).toBe('ambiguous-fallback');
    expect(resClose.text).toBe(expectedStreamText(blankCloseToBaseline));

    // End-of-page empty-EOL items in left column and at bottom of page are accounted for cleanly
    const endOfPageEol: PdfTextItem[] = [
      item('We want a modern website built.', 50, 720, 165),
      item(' ', 215, 720, 95, { height: 0 }),
      item('Need launch by 20 Dec.', 310, 720, 140, { hasEOL: true }),
      item('Include 5 core pages and blog.', 50, 702, 165),
      item(' ', 215, 702, 95, { height: 0 }),
      item('We will send all text and photos.', 310, 702, 175, { hasEOL: true }),
      item('', 50, 684, 0, { height: 0, hasEOL: true }), // blank break after left column
      item('', 310, 666, 0, { height: 0, hasEOL: true }), // trailing end-of-page EOL
    ];
    const resEndEol = reconstructPdfPageLayout(endOfPageEol);
    expect(resEndEol.classification).toBe('multi-column');
    expect(new Set([...resEndEol.orderedItemIndices, ...resEndEol.excludedGutterItemIndices]).size).toBe(8);
    expect(resEndEol.text).toBe(
      [
        'We want a modern website built.',
        'Include 5 core pages and blog.',
        '',
        'Need launch by 20 Dec.',
        'We will send all text and photos.',
      ].join('\n'),
    );
  });

  it('5. fixes synthetic spacing inconsistencies and handles tabs and NBSP explicitly', () => {
    // Intervening empty-EOL item must not block genuine horizontal word gap
    const interveningEmptyEol: PdfTextItem[] = [
      item('We', 50, 720, 16),
      item('', 66, 720, 0, { height: 0, hasEOL: false }),
      item('want', 70, 720, 26),
      item('a modern website.', 100, 720, 110),
      item(' ', 210, 720, 100, { height: 0 }),
      item('Need launch by 20 Dec.', 310, 720, 140, { hasEOL: true }),
      item('Include 5 core pages.', 50, 702, 140),
      item(' ', 190, 702, 120, { height: 0 }),
      item('Content arrives Friday.', 310, 702, 140),
    ];
    // Give the intervening item hasEOL: true so it enters meaningful items
    interveningEmptyEol[1] = item('', 66, 720, 0, { height: 0, hasEOL: true });
    const resIntervening = reconstructPdfPageLayout(interveningEmptyEol);
    expect(resIntervening.classification).toBe('multi-column');
    expect(resIntervening.text).toContain('We want a modern website.');

    // Tightly tracked word fragment (1.5pt gap at 12pt font) must NOT receive an invented space
    const trackedFragment: PdfTextItem[] = [
      item('W', 50, 720, 10),
      item('ebsite', 61.5, 720, 40),
      item('design for our studio.', 105, 720, 110),
      item(' ', 215, 720, 95, { height: 0 }),
      item('Need launch by 20 Dec.', 310, 720, 140, { hasEOL: true }),
      item('Include 5 core pages and blog.', 50, 702, 165),
      item(' ', 215, 702, 95, { height: 0 }),
      item('We will send all text and photos.', 310, 702, 175),
    ];
    const resTracked = reconstructPdfPageLayout(trackedFragment);
    expect(resTracked.classification).toBe('multi-column');
    expect(resTracked.text).toContain('Website design for our studio.');
    expect(resTracked.text).not.toContain('W ebsite');

    // Genuine >= 0.25*fontSize horizontal gap without explicit space gets a synthetic space
    const genuineGap: PdfTextItem[] = [
      item('Build', 50, 720, 30),
      item('website', 85, 720, 45), // 5pt gap >= 3pt (0.25 * 12)
      item(' ', 130, 720, 180, { height: 0 }),
      item('Launch by 20 Dec.', 310, 720, 115, { hasEOL: true }),
      item('Five pages plus blog.', 50, 702, 130),
      item(' ', 180, 702, 130, { height: 0 }),
      item('Photos sent Monday.', 310, 702, 120),
    ];
    const resGenuine = reconstructPdfPageLayout(genuineGap);
    expect(resGenuine.classification).toBe('multi-column');
    expect(resGenuine.text).toContain('Build website');

    // Intra-column wide tab and NBSP are preserved verbatim (never excluded as gutter)
    const intraTabAndNbsp: PdfTextItem[] = [
      item('We', 50, 720, 16),
      item('\t', 66, 720, 28, { height: 0 }),
      item('want', 94, 720, 26),
      item('\u00A0', 120, 720, 26, { height: 0 }),
      item('website.', 146, 720, 50),
      item(' ', 196, 720, 114, { height: 0 }),
      item('Need launch by 20 Dec.', 310, 720, 140, { hasEOL: true }),
      item('Include 5 core pages and blog.', 50, 702, 165),
      item(' ', 215, 702, 95, { height: 0 }),
      item('We will send all text and photos.', 310, 702, 175),
    ];
    const resIntraWs = reconstructPdfPageLayout(intraTabAndNbsp);
    expect(resIntraWs.classification).toBe('multi-column');
    expect(resIntraWs.excludedGutterItemIndices).toEqual([5, 8]);
    expect(resIntraWs.orderedItemIndices).toContain(1);
    expect(resIntraWs.orderedItemIndices).toContain(3);
    expect(resIntraWs.text).toContain('We\twant\u00A0website.');

    // Cross-column wide tab or NBSP is never silently excluded as synthetic gutter filler -> fallback
    const crossColumnTab: PdfTextItem[] = [
      item('We want a modern website built.', 50, 720, 165),
      item('\t', 215, 720, 95, { height: 0 }),
      item('Need launch by 20 Dec.', 310, 720, 140, { hasEOL: true }),
      item('Include 5 core pages and blog.', 50, 702, 165),
      item('\u00A0', 215, 702, 95, { height: 0 }),
      item('We will send all text and photos.', 310, 702, 175),
    ];
    const resCrossTab = reconstructPdfPageLayout(crossColumnTab);
    expect(resCrossTab.classification).toBe('ambiguous-fallback');
    expect(resCrossTab.excludedGutterItemIndices).toEqual([]);
    expect(resCrossTab.text).toBe(expectedStreamText(crossColumnTab));
  });

  it('6. detects Arabic and Hebrew RTL scripts even when dir is incorrectly marked ltr', () => {
    const arabicAsLtr: PdfTextItem[] = [
      item('نريد موقعا إلكترونيا حديثا', 360, 720, 120, { dir: 'ltr' }),
      item(' ', 240, 720, 120, { dir: 'ltr', height: 0 }),
      item('الموعد النهائي عشرون ديسمبر', 80, 720, 120, { dir: 'ltr', hasEOL: true }),
      item('خمس صفحات رئيسية ومدونة', 360, 702, 120, { dir: 'ltr' }),
      item(' ', 240, 702, 120, { dir: 'ltr', height: 0 }),
      item('الميزانية خمسة آلاف دولار', 80, 702, 120, { dir: 'ltr' }),
    ];
    const resArabic = reconstructPdfPageLayout(arabicAsLtr);
    expect(resArabic.classification).toBe('ambiguous-fallback');
    expect(resArabic.usedFallback).toBe(true);
    expect(resArabic.fallbackReason).toMatch(/RTL/i);
    expect(resArabic.text).toBe(expectedStreamText(arabicAsLtr));

    const hebrewAsLtr: PdfTextItem[] = [
      item('אתר אינטרנט מודרני', 360, 720, 100, { dir: 'ltr' }),
      item(' ', 240, 720, 120, { dir: 'ltr', height: 0 }),
      item('חמישה עמודים ובלוג', 80, 720, 100, { dir: 'ltr' }),
    ];
    const resHebrew = reconstructPdfPageLayout(hebrewAsLtr);
    expect(resHebrew.classification).toBe('ambiguous-fallback');
    expect(resHebrew.usedFallback).toBe(true);
    expect(resHebrew.fallbackReason).toMatch(/RTL/i);
    expect(resHebrew.text).toBe(expectedStreamText(hebrewAsLtr));
  });

  it('7. preserves line info on letterSpacingFindings and accepts optional pageNumber context without formatting warnings', () => {
    const items: PdfTextItem[] = [
      item('W E B S I T E', 50, 720, 72, { hasEOL: true }),
      item('Normal follow-up copy.', 50, 702, 120),
    ];

    const withoutPage = reconstructPdfPageLayout(items);
    expect(withoutPage.letterSpacingFindings).toHaveLength(1);
    expect(withoutPage.letterSpacingFindings[0]).toMatchObject({
      lineIndex: 0,
      lineNumber: 1,
      itemIndex: 0,
      text: 'W E B S I T E',
    });
    expect(withoutPage.letterSpacingFindings[0]!.pageNumber).toBeUndefined();
    expect(withoutPage.warnings[0]).toMatch(/^Line 1:/);

    const withPage = reconstructPdfPageLayout(items, { pageNumber: 3 });
    expect(withPage.letterSpacingFindings[0]!.pageNumber).toBe(3);
    expect(withPage.letterSpacingFindings[0]!.lineNumber).toBe(1);
    expect(withPage.warnings[0]).toMatch(/^Line 1:/);
  });
});

describe('Phase 4G — extended property-based guarantees across all invariants', () => {
  const safeWord = fc.constantFrom('website', 'modern', 'pages', 'deadline', 'budget', 'client', 'studio');

  const phase4gArb = fc
    .record({
      kind: fc.constantFrom(
        'multi-region-disjoint-gutters',
        'two-col-prose-with-colon',
        'left-blank-plus-gutter-blank',
        'intra-tab-and-tracked-word',
        'rtl-ltr-script',
      ),
      words: fc.array(safeWord, { minLength: 5, maxLength: 7 }),
      dx: fc.double({ min: -3, max: 3, noNaN: true }),
      dy: fc.double({ min: -1, max: 1, noNaN: true }),
    })
    .map(({ kind, words, dx, dy }) => {
      const items: PdfTextItem[] = [];
      if (kind === 'multi-region-disjoint-gutters') {
        items.push(item('Deliverable:', 50, 760, 65));
        items.push(item(' ', 115, 760, 85, { height: 0 }));
        items.push(item(words.slice(0, 2).join(' '), 200, 760, 80, { hasEOL: true }));
        items.push(item('Budget:', 50, 742, 44));
        items.push(item(' ', 94, 742, 106, { height: 0 }));
        items.push(item('5000 usd', 200, 742, 52, { hasEOL: true }));
        items.push(item('FULL WIDTH SECTION HEADING FOR CLIENT BRIEF', 50, 710, 360, { hasEOL: true }));
        items.push(item(`We want a ${words[0]} ${words[1]} built`, 50 + dx, 680 + dy, 180));
        items.push(item(' ', 230 + dx, 680 + dy, 80 - dx, { height: 0 }));
        items.push(item(`The ${words[2]} deadline is 20 Dec.`, 310, 680 + dy, 165, { hasEOL: true }));
        items.push(item(`Include 5 ${words[3]} pages and blog.`, 50 + dx, 662 + dy, 180));
        items.push(item(' ', 230 + dx, 662 + dy, 80 - dx, { height: 0 }));
        items.push(item(`Send ${words[4]} photos before Friday.`, 310, 662 + dy, 175));
      } else if (kind === 'two-col-prose-with-colon') {
        items.push(item(`Before launch we need ${words[0]}:`, 50 + dx, 720 + dy, 165));
        items.push(item(' ', 215 + dx, 720 + dy, 95 - dx, { height: 0 }));
        items.push(item(`Our team handles ${words[1]} setup.`, 310, 720 + dy, 165, { hasEOL: true }));
        items.push(item(`Five core ${words[2]} pages and blog.`, 50 + dx, 702 + dy, 165));
        items.push(item(' ', 215 + dx, 702 + dy, 95 - dx, { height: 0 }));
        items.push(item(`Delivery target for ${words[3]} is Friday.`, 310, 702 + dy, 170));
      } else if (kind === 'left-blank-plus-gutter-blank') {
        items.push(item(`We want a ${words[0]} website.`, 50, 720, 165));
        items.push(item(' ', 215, 720, 95, { height: 0 }));
        items.push(item(`Launch ${words[1]} by 20 Dec.`, 310, 720, 140, { hasEOL: true }));
        items.push(item('', 50, 702, 0, { height: 0, hasEOL: true }));
        items.push(item('   ', 250, 702, 12, { height: 0, hasEOL: false }));
        items.push(item(`Include ${words[2]} pages and blog.`, 50, 684, 165));
        items.push(item(' ', 215, 684, 95, { height: 0 }));
        items.push(item(`Confirm ${words[3]} before Monday.`, 310, 684, 165));
      } else if (kind === 'intra-tab-and-tracked-word') {
        items.push(item('W', 50, 720, 10));
        items.push(item('ebsite', 61.5, 720, 40));
        items.push(item('\t', 101.5, 720, 26, { height: 0 }));
        items.push(item(`${words[0]}`, 127.5, 720, 50));
        items.push(item(' ', 177.5, 720, 132.5, { height: 0 }));
        items.push(item(`Need ${words[1]} by 20 Dec.`, 310, 720, 140, { hasEOL: true }));
        items.push(item(`Include ${words[2]} and ${words[3]}.`, 50, 702, 165));
        items.push(item(' ', 215, 702, 95, { height: 0 }));
        items.push(item(`Send ${words[4]} text and photos.`, 310, 702, 175));
      } else {
        items.push(item(`אתר ${words[0]} מודרני`, 360, 720, 100, { dir: 'ltr' }));
        items.push(item(' ', 240, 720, 120, { dir: 'ltr', height: 0 }));
        items.push(item('חמישה עמודים', 80, 720, 95, { dir: 'ltr' }));
      }
      return { kind, items };
    });

  it('satisfies unconditional disjoint accounting, determinism, non-mutation, fallback parity, and classification stability (100 cases)', () => {
    fc.assert(
      fc.property(phase4gArb, ({ kind, items }) => {
        const snapshotStrs = items.map(it => it.str);
        const first = reconstructPdfPageLayout(items);
        const second = reconstructPdfPageLayout(items);

        // 1. Determinism & zero mutation of input item strings
        expect(first).toEqual(second);
        expect(items.map(it => it.str)).toEqual(snapshotStrs);

        // 2. Complete & disjoint partition of all meaningful items (str.length > 0 || hasEOL)
        const orderedSet = new Set(first.orderedItemIndices);
        const excludedSet = new Set(first.excludedGutterItemIndices);
        expect(orderedSet.size).toBe(first.orderedItemIndices.length);
        expect(excludedSet.size).toBe(first.excludedGutterItemIndices.length);

        for (const idx of first.excludedGutterItemIndices) {
          expect(orderedSet.has(idx)).toBe(false);
          // Only confirmed plain ASCII spaces may be excluded as gutter spacers
          expect(/^[ ]+$/.test(items[idx]!.str)).toBe(true);
          expect(items[idx]!.width).toBeGreaterThanOrEqual(24);
        }

        const meaningfulIndices = new Set<number>();
        items.forEach((it, idx) => {
          if (it.str.length > 0 || it.hasEOL) {
            meaningfulIndices.add(idx);
            expect(orderedSet.has(idx) || excludedSet.has(idx)).toBe(true);
          } else {
            expect(orderedSet.has(idx) || excludedSet.has(idx)).toBe(false);
          }
          if (it.str.trim().length > 0) {
            expect(orderedSet.has(idx)).toBe(true);
            expect(first.text).toContain(it.str);
          }
        });
        expect(orderedSet.size + excludedSet.size).toBe(meaningfulIndices.size);

        // 3. Exact stream-order fallback parity & expected classifications under bounded perturbations
        if (first.usedFallback || first.classification === 'single-column') {
          expect(first.excludedGutterItemIndices).toEqual([]);
          expect(first.text).toBe(expectedStreamText(items));
        }
        if (kind === 'multi-region-disjoint-gutters' || kind === 'two-col-prose-with-colon' || kind === 'intra-tab-and-tracked-word') {
          expect(first.classification).toBe('multi-column');
          expect(first.usedFallback).toBe(false);
        } else {
          expect(first.classification).toBe('ambiguous-fallback');
          expect(first.usedFallback).toBe(true);
        }
        if (kind === 'intra-tab-and-tracked-word') {
          expect(first.text).toContain('Website\t');
          expect(first.text).not.toContain('W ebsite');
        }
      }),
      { seed: 20261210, numRuns: 100 },
    );
  });
});

describe('Phase 4I — final corrective fixes (mixed tables, single-column EOL/letter-spacing, stacked whitespace)', () => {
  const buildProseBelowHeading = (startY = 660): PdfTextItem[] => [
    item('DETAILED PROJECT SCOPE SECTION', 50, startY + 32, 340, { hasEOL: true }),
    item('We want a modern website built', 50, startY, 175),
    item(' ', 225, startY, 95, { height: 0 }),
    item('The launch deadline is 20 Dec.', 320, startY, 170, { hasEOL: true }),
    item('with five core pages and blog.', 50, startY - 18, 175),
    item(' ', 225, startY - 18, 95, { height: 0 }),
    item('We will send all text and photos.', 320, startY - 18, 180),
  ];

  it('Fix 1: produces identical table output standalone, above prose, and below prose across spacing and EOL variants', () => {
    const cases: Array<{ name: string; makeTable: (topY: number) => PdfTextItem[] }> = [
      {
        name: 'with-explicit-spaces',
        makeTable: topY => [
          item('Deliverable:', 50, topY, 65),
          item(' ', 115, topY, 85, { height: 0 }),
          item('Website', 200, topY, 45, { hasEOL: true }),
          item('Budget:', 50, topY - 18, 44),
          item(' ', 94, topY - 18, 106, { height: 0 }),
          item('5000 usd', 200, topY - 18, 52, { hasEOL: true }),
        ],
      },
      {
        name: 'without-synthetic-spaces',
        makeTable: topY => [
          item('Deliverable:', 50, topY, 65),
          item('Website', 200, topY, 45, { hasEOL: true }),
          item('Budget:', 50, topY - 18, 44),
          item('$5000', 200, topY - 18, 35, { hasEOL: true }),
        ],
      },
      {
        name: 'mid-row-hasEOL',
        makeTable: topY => [
          item('Deliverable:', 50, topY, 65, { hasEOL: true }),
          item('Website', 200, topY, 45, { hasEOL: true }),
          item('Budget:', 50, topY - 18, 44),
          item(' ', 94, topY - 18, 106, { height: 0 }),
          item('5000 usd', 200, topY - 18, 52, { hasEOL: true }),
        ],
      },
      {
        name: 'right-before-left-stream-order',
        makeTable: topY => [
          item('Website', 200, topY, 45),
          item('Deliverable:', 50, topY, 65, { hasEOL: true }),
          item('5000 usd', 200, topY - 18, 52),
          item('Budget:', 50, topY - 18, 44, { hasEOL: true }),
        ],
      },
    ];

    for (const c of cases) {
      const standaloneItems = c.makeTable(760);
      const standalone = reconstructPdfPageLayout(standaloneItems);
      expect(standalone.classification).toBe('key-value-table');

      const aboveItems = [...c.makeTable(760), ...buildProseBelowHeading(660)];
      const aboveRes = reconstructPdfPageLayout(aboveItems);
      expect(aboveRes.classification).toBe('multi-column');
      expect(aboveRes.text.startsWith(`${standalone.text}\nDETAILED PROJECT SCOPE SECTION`)).toBe(true);
      // Table gutter spaces/items stay accounted for identically in orderedItemIndices
      standaloneItems.forEach((_, idx) => {
        expect(aboveRes.excludedGutterItemIndices).not.toContain(idx);
        expect(aboveRes.orderedItemIndices).toContain(idx);
      });

      const proseTop: PdfTextItem[] = [
        item('We want a modern website built', 50, 760, 175),
        item(' ', 225, 760, 95, { height: 0 }),
        item('The launch deadline is 20 Dec.', 320, 760, 170, { hasEOL: true }),
        item('with five core pages and blog.', 50, 742, 175),
        item(' ', 225, 742, 95, { height: 0 }),
        item('We will send all text and photos.', 320, 742, 180, { hasEOL: true }),
        item('KEY PROJECT SUMMARY TABLE SECTION', 50, 710, 340, { hasEOL: true }),
      ];
      const belowItems = [...proseTop, ...c.makeTable(660)];
      const belowRes = reconstructPdfPageLayout(belowItems);
      expect(belowRes.classification).toBe('multi-column');
      expect(belowRes.text.endsWith(`KEY PROJECT SUMMARY TABLE SECTION\n${standalone.text}`)).toBe(true);
      standaloneItems.forEach((_, idx) => {
        const globalIdx = proseTop.length + idx;
        expect(belowRes.excludedGutterItemIndices).not.toContain(globalIdx);
        expect(belowRes.orderedItemIndices).toContain(globalIdx);
      });
    }
  });

  it('Fix 2: preserves single-column classification, stream text, and letter-spacing findings with same-baseline empty-EOL', () => {
    const singleColWithExtraEolAndHeading: PdfTextItem[] = [
      item('W E B S I T E', 50, 740, 72, { hasEOL: true }),
      item('Build a modern studio site.', 50, 720, 145, { hasEOL: true }),
      item('', 50, 720, 0, { height: 0, hasEOL: true }),
      item('Include 5 core pages.', 50, 684, 120),
    ];

    const resSingle = reconstructPdfPageLayout(singleColWithExtraEolAndHeading);
    expect(resSingle.classification).toBe('single-column');
    expect(resSingle.usedFallback).toBe(false);
    expect(resSingle.text).toBe(expectedStreamText(singleColWithExtraEolAndHeading));
    expect(resSingle.orderedItemIndices).toEqual([0, 1, 2, 3]);
    expect(resSingle.letterSpacingFindings).toHaveLength(1);
    expect(resSingle.letterSpacingFindings[0]).toMatchObject({
      lineNumber: 1,
      text: 'W E B S I T E',
    });

    // Preserves letter-spacing findings even on non-horizontal stream-order fallback
    const rotatedWithLetterSpacing: PdfTextItem[] = [
      item('W E B S I T E', 50, 740, 72, { hasEOL: true }),
      item('WATERMARK', 300, 400, 90, { transform: [0, 12, -12, 0, 300, 400] }),
    ];
    const resRotated = reconstructPdfPageLayout(rotatedWithLetterSpacing);
    expect(resRotated.classification).toBe('ambiguous-fallback');
    expect(resRotated.letterSpacingFindings).toHaveLength(1);
    expect(resRotated.letterSpacingFindings[0]!.text).toBe('W E B S I T E');

    // Genuine multi-column ambiguity still falls back cleanly while keeping letter-spacing findings
    const multiColSameBaselineExtraEol: PdfTextItem[] = [
      item('W E B S I T E', 50, 750, 72, { hasEOL: true }),
      item('We want a modern website.', 50, 720, 165, { hasEOL: true }),
      item('', 50, 720, 0, { height: 0, hasEOL: true }),
      item('Need launch by 20 Dec.', 310, 720, 140, { hasEOL: true }),
      item('Include 5 pages and blog.', 50, 684, 165),
      item(' ', 215, 684, 95, { height: 0 }),
      item('Content arrives Monday.', 310, 684, 140),
    ];
    const resMultiFallback = reconstructPdfPageLayout(multiColSameBaselineExtraEol);
    expect(resMultiFallback.classification).toBe('ambiguous-fallback');
    expect(resMultiFallback.usedFallback).toBe(true);
    expect(resMultiFallback.text).toBe(expectedStreamText(multiColSameBaselineExtraEol));
    expect(resMultiFallback.letterSpacingFindings).toHaveLength(1);
  });

  it('Fix 3: never silently merges stacked whitespace-only lines across all hasEOL combinations', () => {
    const withStackedBlankInMultiCol = (upper: PdfTextItem, lower: PdfTextItem, trailingText = true): PdfTextItem[] => {
      const items: PdfTextItem[] = [
        item('We want a modern website.', 50, 740, 165),
        item(' ', 215, 740, 95, { height: 0 }),
        item('Need launch by 20 Dec.', 310, 740, 140, { hasEOL: true }),
        upper,
        lower,
      ];
      if (trailingText) {
        items.push(
          item('Include 5 pages and blog.', 50, 684, 165),
          item(' ', 215, 684, 95, { height: 0 }),
          item('Content arrives Monday.', 310, 684, 140),
        );
      }
      return items;
    };

    // 1. hasEOL: true followed by hasEOL: false
    const trueThenFalse = withStackedBlankInMultiCol(
      item('   ', 50, 702, 12, { height: 0, hasEOL: true }),
      item('  ', 50, 700, 8, { height: 0, hasEOL: false }),
    );
    const resTF = reconstructPdfPageLayout(trueThenFalse);
    expect(resTF.classification).toBe('ambiguous-fallback');
    expect(resTF.text).toBe(expectedStreamText(trueThenFalse));
    expect(resTF.orderedItemIndices).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);

    // 2. hasEOL: false followed by hasEOL: true
    const falseThenTrue = withStackedBlankInMultiCol(
      item('   ', 50, 702, 12, { height: 0, hasEOL: false }),
      item('  ', 50, 700, 8, { height: 0, hasEOL: true }),
    );
    const resFT = reconstructPdfPageLayout(falseThenTrue);
    expect(resFT.classification).toBe('ambiguous-fallback');
    expect(resFT.text).toBe(expectedStreamText(falseThenTrue));

    // 3. Both items with hasEOL: true
    const trueThenTrue = withStackedBlankInMultiCol(
      item('   ', 50, 702, 12, { height: 0, hasEOL: true }),
      item('  ', 50, 700, 8, { height: 0, hasEOL: true }),
    );
    const resTT = reconstructPdfPageLayout(trueThenTrue);
    expect(resTT.classification).toBe('ambiguous-fallback');
    expect(resTT.text).toBe(expectedStreamText(trueThenTrue));

    // 4. Both items with hasEOL: false
    const falseThenFalse = withStackedBlankInMultiCol(
      item('   ', 50, 702, 12, { height: 0, hasEOL: false }),
      item('  ', 50, 700, 8, { height: 0, hasEOL: false }),
    );
    const resFF = reconstructPdfPageLayout(falseThenFalse);
    expect(resFF.classification).toBe('ambiguous-fallback');
    expect(resFF.text).toBe(expectedStreamText(falseThenFalse));

    // 5. Well-separated whitespace-only line followed by actual text in multi-column mode
    const spacedBlankBeforeText: PdfTextItem[] = [
      item('We want a modern website.', 50, 740, 165),
      item(' ', 215, 740, 95, { height: 0 }),
      item('Need launch by 20 Dec.', 310, 740, 140, { hasEOL: true }),
      item('   ', 50, 712, 12, { height: 0, hasEOL: true }),
      item('Include 5 pages and blog.', 50, 684, 165),
      item(' ', 215, 684, 95, { height: 0 }),
      item('Content arrives Monday.', 310, 684, 140),
    ];
    const resSeparatedBlank = reconstructPdfPageLayout(spacedBlankBeforeText);
    expect(resSeparatedBlank.classification).toBe('multi-column');
    expect(resSeparatedBlank.text).toBe(
      [
        'We want a modern website.',
        '   ',
        'Include 5 pages and blog.',
        'Need launch by 20 Dec.',
        'Content arrives Monday.',
      ].join('\n'),
    );

    // 6. Stacked whitespace-only lines at the end of a page
    const stackedAtEndOfPage = withStackedBlankInMultiCol(
      item('   ', 50, 702, 12, { height: 0, hasEOL: true }),
      item('  ', 50, 700, 8, { height: 0, hasEOL: false }),
      false,
    );
    const resEndPage = reconstructPdfPageLayout(stackedAtEndOfPage);
    expect(resEndPage.classification).toBe('ambiguous-fallback');
    expect(resEndPage.text).toBe(expectedStreamText(stackedAtEndOfPage));
    expect(resEndPage.orderedItemIndices).toEqual([0, 1, 2, 3, 4]);
  });

  it('property-based: guarantees mixed-table context invariance, single-column spacing preservation, and disjoint partitioning (80 cases)', () => {
    const safeVal = fc.constantFrom('Website', '5000 usd', '20 Dec', 'Five pages');
    const phase4iArb = fc.record({
      useSpacesInTable: fc.boolean(),
      midRowEol: fc.boolean(),
      reverseTableStreamOrder: fc.boolean(),
      upperWsEol: fc.boolean(),
      lowerWsEol: fc.boolean(),
      valA: safeVal,
      valB: safeVal,
    });

    fc.assert(
      fc.property(phase4iArb, ({ useSpacesInTable, midRowEol, reverseTableStreamOrder, upperWsEol, lowerWsEol, valA, valB }) => {
        const makeTable = (topY: number): PdfTextItem[] => {
          const r1Left = item('Deliverable:', 50, topY, 65, { hasEOL: midRowEol });
          const r1Space = item(' ', 115, topY, 85, { height: 0 });
          const r1Right = item(valA, 200, topY, 65, { hasEOL: true });
          const r2Left = item('Budget:', 50, topY - 18, 44);
          const r2Space = item(' ', 94, topY - 18, 106, { height: 0 });
          const r2Right = item(valB, 200, topY - 18, 65, { hasEOL: true });

          if (reverseTableStreamOrder) {
            return [r1Right, r1Left, r2Right, r2Left];
          }
          return useSpacesInTable ? [r1Left, r1Space, r1Right, r2Left, r2Space, r2Right] : [r1Left, r1Right, r2Left, r2Right];
        };

        const tableOnly = reconstructPdfPageLayout(makeTable(760));
        expect(tableOnly.classification).toBe('key-value-table');

        const mixedAbove = reconstructPdfPageLayout([...makeTable(760), ...buildProseBelowHeading(660)]);
        expect(mixedAbove.classification).toBe('multi-column');
        expect(mixedAbove.text.startsWith(`${tableOnly.text}\nDETAILED PROJECT SCOPE SECTION`)).toBe(true);

        // Stacked whitespace-only single-column vs multi-column invariants
        const singleColStacked: PdfTextItem[] = [
          item('W E B S I T E', 50, 740, 72, { hasEOL: true }),
          item('   ', 50, 720, 12, { height: 0, hasEOL: upperWsEol }),
          item('  ', 50, 718, 8, { height: 0, hasEOL: lowerWsEol }),
          item('Single column line.', 50, 684, 110),
        ];
        const resSingle = reconstructPdfPageLayout(singleColStacked);
        expect(resSingle.classification).toBe('single-column');
        expect(resSingle.text).toBe(expectedStreamText(singleColStacked));
        expect(resSingle.letterSpacingFindings).toHaveLength(1);
        expect(resSingle.orderedItemIndices).toEqual([0, 1, 2, 3]);
        expect(resSingle.excludedGutterItemIndices).toEqual([]);
      }),
      { seed: 20261211, numRuns: 80 },
    );
  });
});
