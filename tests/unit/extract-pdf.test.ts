import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { getDocument, GlobalWorkerOptions, VerbosityLevel } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it, vi } from 'vitest';
import { ExtractionResultSchema } from '../../src/contract/schemas';
import { analyze } from '../../src/engine/analyze';
import { extractFile } from '../../src/extract/extract';
import { configurePdfWorker, extractPdfBytes, MAX_PDF_PAGES } from '../../src/extract/pdf';
import { provenanceFromExtraction } from '../../src/ui/provenance';

vi.mock('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url', async () => {
  const { resolve } = await import('node:path');
  const { pathToFileURL } = await import('node:url');
  return {
    default: pathToFileURL(resolve('node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs')).href,
  };
});

const localWorkerUrl = pathToFileURL(
  resolve('node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs'),
).href;

const encoder = new TextEncoder();

function escapePdfLiteral(text: string): string {
  return text.replaceAll('\\', '\\\\').replaceAll('(', '\\(').replaceAll(')', '\\)');
}

interface PdfPageSpec {
  lines?: string[];
  rawStream?: string;
}

/** Build a deterministic, uncompressed PDF 1.4 byte array in memory with zero external helpers. */
function makePdf(
  pages: PdfPageSpec[],
  options: { encrypt?: boolean; toUnicode?: Record<number, string> } = {},
): Uint8Array {
  const objects: string[] = [];
  const addObj = (body: string): number => {
    objects.push(body);
    return objects.length;
  };

  const catalogId = addObj(''); // placeholder 1
  const pagesId = addObj(''); // placeholder 2

  let toUnicodeId: number | undefined;
  if (options.toUnicode && Object.keys(options.toUnicode).length > 0) {
    const entries = Object.entries(options.toUnicode)
      .map(([code, hex]) => `<${Number(code).toString(16).padStart(2, '0').toUpperCase()}> <${hex}>`)
      .join('\n');
    const cmap = [
      '/CIDInit /ProcSet findresource begin',
      '12 dict begin',
      'begincmap',
      '/CMapName /BriefReadyTest def',
      '/CMapType 2 def',
      '1 begincodespacerange',
      '<00> <FF>',
      'endcodespacerange',
      `${Object.keys(options.toUnicode).length} beginbfchar`,
      entries,
      'endbfchar',
      'endcmap',
      'CMapName currentdict /CMap defineresource pop',
      'end',
      'end',
    ].join('\n');
    toUnicodeId = addObj(`<< /Length ${cmap.length} >>\nstream\n${cmap}\nendstream`);
  }

  const fontId = addObj(
    `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica${toUnicodeId ? ` /ToUnicode ${toUnicodeId} 0 R` : ''} >>`,
  );

  const pageIds: number[] = [];
  for (const spec of pages) {
    let contentRef = '';
    if (spec.rawStream !== undefined) {
      const contentId = addObj(
        `<< /Length ${spec.rawStream.length} >>\nstream\n${spec.rawStream}\nendstream`,
      );
      contentRef = ` /Contents ${contentId} 0 R`;
    } else if (spec.lines && spec.lines.length > 0) {
      const ops = ['BT', '/F1 12 Tf'];
      let y = 720;
      for (const line of spec.lines) {
        ops.push(`1 0 0 1 50 ${y} Tm (${escapePdfLiteral(line)}) Tj`);
        y -= 18;
      }
      ops.push('ET');
      const stream = ops.join('\n');
      const contentId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
      contentRef = ` /Contents ${contentId} 0 R`;
    }
    const pageId = addObj(
      `<< /Type /Page /MediaBox [0 0 612 792] /Parent ${pagesId} 0 R /Resources << /Font << /F1 ${fontId} 0 R >> >>${contentRef} >>`,
    );
    pageIds.push(pageId);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Count ${pageIds.length} /Kids [${pageIds.map(id => `${id} 0 R`).join(' ')}] >>`;

  let encryptRef = '';
  if (options.encrypt) {
    const encryptId = addObj(
      '<< /Filter /Standard /V 2 /R 3 /Length 128 /O <00112233445566778899AABBCCDDEEFF00112233445566778899AABBCCDDEEFF> /U <00112233445566778899AABBCCDDEEFF00112233445566778899AABBCCDDEEFF> /P -4 >>',
    );
    encryptRef = ` /Encrypt ${encryptId} 0 R`;
  }

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R${encryptRef} >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return encoder.encode(pdf);
}

function makeFile(name: string, bytes: Uint8Array): Pick<File, 'name' | 'size' | 'arrayBuffer'> {
  return {
    name,
    size: bytes.byteLength,
    async arrayBuffer() {
      return bytes.slice().buffer;
    },
  };
}

describe('PDF local text extraction via PDF.js', () => {
  it('extracts a valid multi-page PDF with exact page boundaries and schema validation', async () => {
    const bytes = makePdf([
      { lines: ['Build a modern website quickly'] },
      { lines: ['5 pages: home, about, services, contact, blog'] },
    ]);
    const result = await extractFile(makeFile('Request.PDF', bytes));

    expect(ExtractionResultSchema.safeParse(result).success).toBe(true);
    expect(result.filename).toBe('Request.PDF');
    expect(result.format).toBe('pdf');
    expect(result.method).toBe('pdfjs-text');
    expect(result.trust).toBe('text-layer');
    expect(result.humanReviewed).toBe(false);
    expect(result.warnings).toEqual([]);
    expect(result.text).toBe(
      'Build a modern website quickly\n\n5 pages: home, about, services, contact, blog',
    );
    expect(result.metadata.pageCount).toBe(2);
    expect(result.metadata.pages).toEqual([
      { page: 1, start: 0, end: 30, hasText: true },
      { page: 2, start: 32, end: 77, hasText: true },
    ]);
    expect(result.text.slice(0, 30)).toBe('Build a modern website quickly');
    expect(result.text.slice(32, 77)).toBe('5 pages: home, about, services, contact, blog');
  });

  it('tracks empty/scanned pages in pageMap without inventing text or phantom separators', async () => {
    const bytes = makePdf([
      { lines: ['website'] },
      { rawStream: 'q 100 0 0 100 0 0 cm Q' }, // graphics/image-like page with no text
      { lines: ['5 pages'] },
    ]);
    const result = await extractPdfBytes('mixed.pdf', bytes);

    expect(ExtractionResultSchema.safeParse(result).success).toBe(true);
    expect(result.text).toBe('website\n\n5 pages');
    expect(result.metadata.pages).toEqual([
      { page: 1, start: 0, end: 7, hasText: true },
      { page: 2, start: 7, end: 7, hasText: false },
      { page: 3, start: 9, end: 16, hasText: true },
    ]);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain('Page 2');

    const analysis = analyze(result.text);
    const pagesDiag = analysis.diagnostics.find(d => d.ruleId === 'BR-303');
    expect(pagesDiag?.quote).toEqual({ text: '5 pages', start: 9, end: 16 });
    const pageForQuote = result.metadata.pages!.find(
      p => p.hasText && pagesDiag!.quote!.start >= p.start && pagesDiag!.quote!.end <= p.end,
    );
    expect(pageForQuote?.page).toBe(3);
  });

  it('rejects all-blank or scanned/image-only PDFs without performing OCR', async () => {
    const blankOnly = makePdf([{ rawStream: '' }, { rawStream: 'q 1 0 0 1 0 0 cm Q' }]);
    await expect(extractPdfBytes('scanned.pdf', blankOnly)).rejects.toThrow(/OCR is not enabled/i);
  });

  it('preserves Unicode and emoji UTF-16 offsets accurately without mojibake', async () => {
    const bytes = makePdf(
      [{ rawStream: 'BT /F1 12 Tf 10 100 Td (\\001 website \\002) Tj ET' }],
      { toUnicode: { 1: 'D83DDE00', 2: '20AC' } }, // U+1F600 😀 + U+20AC €
    );
    const result = await extractPdfBytes('emoji.pdf', bytes);

    expect(result.text).toBe('😀 website €');
    expect(result.text.codePointAt(0)).toBe(0x1f600);
    expect([result.text.charCodeAt(0), result.text.charCodeAt(1)]).toEqual([0xd83d, 0xde00]);
    expect(result.text.codePointAt(11)).toBe(0x20ac);

    const analysis = analyze(result.text);
    const deliverable = analysis.diagnostics.find(d => d.ruleId === 'BR-101');
    expect(deliverable?.quote).toEqual({ text: 'website', start: 3, end: 10 });
    expect(result.text.slice(deliverable!.quote!.start, deliverable!.quote!.end)).toBe('website');
  });

  it('rejects corrupt, non-PDF, and encrypted PDFs gracefully', async () => {
    await expect(extractPdfBytes('empty.pdf', new Uint8Array(0))).rejects.toThrow(/empty/i);
    await expect(extractPdfBytes('fake.pdf', encoder.encode('not a pdf document'))).rejects.toThrow(
      /valid, uncorrupted \.pdf/i,
    );

    const valid = makePdf([{ lines: ['website'] }]);
    const corrupt = valid.slice(0, Math.floor(valid.length / 2));
    await expect(extractPdfBytes('corrupt.pdf', corrupt)).rejects.toThrow(/valid, uncorrupted \.pdf/i);

    const encrypted = makePdf([{ lines: ['website'] }], { encrypt: true });
    await expect(extractPdfBytes('locked.pdf', encrypted)).rejects.toThrow(/password-protected|encrypted/i);
  });

  it('enforces the 100-page PDF limit without truncation', async () => {
    expect(MAX_PDF_PAGES).toBe(100);
    const overLimit = makePdf(Array.from({ length: 101 }, () => ({ lines: ['x'] })));
    await expect(extractPdfBytes('101-pages.pdf', overLimit)).rejects.toThrow(/101 pages.*100-page limit/);
  });

  it('enforces the 1 MB file-size limit before reading bytes', async () => {
    const arrayBufferSpy = vi.fn(async () => new ArrayBuffer(0));
    await expect(
      extractFile({
        name: 'huge.pdf',
        size: 1_000_001,
        arrayBuffer: arrayBufferSpy,
      }),
    ).rejects.toThrow(/1 MB/i);
    expect(arrayBufferSpy).not.toHaveBeenCalled();
  });

  it('rejects extracted PDF text exceeding 50,000 UTF-16 characters without truncation', async () => {
    const linesPerPage = Array.from({ length: 25 }, () => 'a'.repeat(45));
    const pages = Array.from({ length: 50 }, () => ({ lines: linesPerPage }));
    const overText = makePdf(pages);
    await expect(extractPdfBytes('over-50k.pdf', overText)).rejects.toThrow(/exceeding the 50,000-character limit/);
  });

  it('validates pageMap and pageCount schema invariants strictly', async () => {
    const valid = await extractPdfBytes('valid.pdf', makePdf([{ lines: ['website'] }]));

    expect(
      ExtractionResultSchema.safeParse({
        ...valid,
        metadata: { ...valid.metadata, pageCount: undefined },
      }).success,
    ).toBe(false);

    expect(
      ExtractionResultSchema.safeParse({
        ...valid,
        metadata: { ...valid.metadata, pageCount: 2 },
      }).success,
    ).toBe(false);

    expect(
      ExtractionResultSchema.safeParse({
        ...valid,
        metadata: { ...valid.metadata, pages: [{ page: 2, start: 0, end: 7, hasText: true }] },
      }).success,
    ).toBe(false);

    expect(
      ExtractionResultSchema.safeParse({
        ...valid,
        metadata: { ...valid.metadata, pages: [{ page: 1, start: 0, end: 99, hasText: true }] },
      }).success,
    ).toBe(false);

    expect(
      ExtractionResultSchema.safeParse({
        ...valid,
        metadata: { ...valid.metadata, pages: [{ page: 1, start: 0, end: 7, hasText: false }] },
      }).success,
    ).toBe(false);

    expect(
      ExtractionResultSchema.safeParse({
        ...valid,
        format: 'txt',
        method: 'utf8-text',
      }).success,
    ).toBe(false);
  });

  it('replaces pre-existing remote worker URLs with the local worker and rejects non-local worker URLs', async () => {
    expect(() => configurePdfWorker('https://cdn.example.com/pdf.worker.min.mjs')).toThrow(/Remote or non-local/i);
    expect(() => configurePdfWorker('//cdn.example.com/pdf.worker.min.mjs')).toThrow(/Remote or non-local/i);
    expect(() => configurePdfWorker('blob:https://example.com/123')).toThrow(/Remote or non-local/i);
    expect(() => configurePdfWorker('')).toThrow(/Remote or non-local/i);

    GlobalWorkerOptions.workerSrc = 'https://cdn.example.com/untrusted-worker.mjs';
    const result = await extractPdfBytes('local-worker.pdf', makePdf([{ lines: ['website'] }]));
    expect(result.text).toBe('website');
    expect(GlobalWorkerOptions.workerSrc).toBe(localWorkerUrl);
    expect(GlobalWorkerOptions.workerSrc).not.toMatch(/^https?:\/\//i);
  });

  it('loads PDF extractor dynamically only for PDF and preserves TXT/MD compatibility', async () => {
    const extractSource = readFileSync(resolve('src/extract/extract.ts'), 'utf8');
    expect(extractSource).toContain("await import('./pdf')");
    expect(extractSource).not.toMatch(/^import\s+\{[^}]*\}\s+from\s+['"]\.\/pdf['"]/m);

    const txt = await extractFile(makeFile('a.txt', encoder.encode('website')));
    const md = await extractFile(makeFile('b.md', encoder.encode('# website')));
    expect(txt.format).toBe('txt');
    expect(md.format).toBe('md');
    expect(txt.metadata.pages).toBeUndefined();
    expect(txt.metadata.pageCount).toBeUndefined();
  });

  it('investigates PDF.js getTextContent() spacing across separately positioned items on one line', async () => {
    const fixtures = [
      {
        name: 'explicit-spaces',
        stream: 'BT /F1 12 Tf 1 0 0 1 50 720 Tm (Build ) Tj 1 0 0 1 80 720 Tm (a ) Tj 1 0 0 1 92 720 Tm (website) Tj ET',
      },
      {
        name: 'visual-gap-no-spaces',
        stream: 'BT /F1 12 Tf 1 0 0 1 50 720 Tm (modern) Tj 1 0 0 1 110 720 Tm (website) Tj ET',
      },
      {
        name: 'small-visual-gap-separate-words',
        stream: 'BT /F1 12 Tf 1 0 0 1 50 720 Tm (modern) Tj 1 0 0 1 94 720 Tm (website) Tj ET',
      },
      {
        name: 'font-switch-visual-gap',
        stream: 'BT /F1 12 Tf 1 0 0 1 50 720 Tm (modern) Tj /F1 12.1 Tf 1 0 0 1 110 720 Tm (website) Tj ET',
      },
      {
        name: 'font-switch-word-parts',
        stream: 'BT /F1 12 Tf 1 0 0 1 50 720 Tm (web) Tj /F1 12.1 Tf 1 0 0 1 72 720 Tm (site) Tj ET',
      },
      {
        name: 'separate-bt-blocks-visual-gap',
        stream: 'BT /F1 12 Tf 1 0 0 1 50 720 Tm (5) Tj ET\nBT /F1 12 Tf 1 0 0 1 70 720 Tm (pages) Tj ET',
      },
      {
        name: 'tj-word-gap',
        stream: 'BT /F1 12 Tf 50 720 Td [(5) -400 (pages)] TJ ET',
      },
      {
        name: 'word-parts-tm-and-tj-kerning',
        stream: 'BT /F1 12 Tf 1 0 0 1 50 720 Tm (web) Tj 1 0 0 1 72 720 Tm (site) Tj 1 0 0 1 50 700 Tm [(web) 20 (site)] TJ ET',
      },
    ];

    const observed: Record<string, { items: Array<{ str: string; hasEOL: boolean; x: number; w: number }>; extracted: string }> = {};
    for (const f of fixtures) {
      const bytes = makePdf([{ rawStream: f.stream }]);
      const task = getDocument({ data: bytes.slice(), verbosity: VerbosityLevel.ERRORS, useWorkerFetch: false });
      const doc = await task.promise;
      const page = await doc.getPage(1);
      const content = await page.getTextContent();
      const items = content.items.flatMap(item =>
        'str' in item
          ? [{ str: item.str, hasEOL: item.hasEOL, x: Number(item.transform[4] ?? 0), w: item.width }]
          : [],
      );
      await task.destroy();

      const extracted = (await extractPdfBytes(`${f.name}.pdf`, bytes)).text;
      observed[f.name] = { items, extracted };
    }

    expect(observed['explicit-spaces']!.items.map(i => i.str)).toEqual(['Build a website']);
    expect(observed['explicit-spaces']!.extracted).toBe('Build a website');

    expect(observed['visual-gap-no-spaces']!.items.map(i => i.str)).toEqual(['modern', ' ', 'website']);
    expect(observed['visual-gap-no-spaces']!.extracted).toBe('modern website');

    expect(observed['small-visual-gap-separate-words']!.items.map(i => i.str)).toEqual(['modern website']);
    expect(observed['small-visual-gap-separate-words']!.extracted).toBe('modern website');

    expect(observed['font-switch-visual-gap']!.items.map(i => i.str)).toEqual(['modern', ' ', 'website']);
    expect(observed['font-switch-visual-gap']!.extracted).toBe('modern website');

    // Separate items that form parts of one word must NOT get a space inserted between them
    expect(observed['font-switch-word-parts']!.items.map(i => i.str)).toEqual(['web', 'site']);
    expect(observed['font-switch-word-parts']!.extracted).toBe('website');
    expect(analyze(observed['font-switch-word-parts']!.extracted).diagnostics.find(d => d.ruleId === 'BR-101')?.quote).toEqual({
      text: 'website',
      start: 0,
      end: 7,
    });

    expect(observed['separate-bt-blocks-visual-gap']!.items.map(i => i.str)).toEqual(['5', ' ', 'pages']);
    expect(observed['separate-bt-blocks-visual-gap']!.extracted).toBe('5 pages');
    expect(analyze(observed['separate-bt-blocks-visual-gap']!.extracted).diagnostics.find(d => d.ruleId === 'BR-303')?.quote).toEqual({
      text: '5 pages',
      start: 0,
      end: 7,
    });

    expect(observed['tj-word-gap']!.extracted).toBe('5 pages');
    expect(observed['word-parts-tm-and-tj-kerning']!.extracted).toBe('website\nwebsite');
  });
});

describe('Phase 4A PDF layout and letter-spacing investigation', () => {
  async function inspectPdfContent(bytes: Uint8Array) {
    const task = getDocument({ data: bytes.slice(), verbosity: VerbosityLevel.ERRORS, useWorkerFetch: false });
    try {
      const doc = await task.promise;
      const page = await doc.getPage(1);
      try {
        const content = await page.getTextContent();
        const items = content.items.flatMap(item =>
          'str' in item
            ? [
                {
                  str: item.str,
                  dir: item.dir,
                  transform: item.transform.map(n => Number(n.toFixed(2))),
                  width: Number(item.width.toFixed(2)),
                  height: Number(item.height.toFixed(2)),
                  fontName: item.fontName,
                  hasEOL: item.hasEOL,
                },
              ]
            : [],
        );
        return { items, styles: content.styles };
      } finally {
        page.cleanup();
      }
    } finally {
      await task.destroy();
    }
  }

  it('inspects two-column interleaved stream order and geometry', async () => {
    const stream = [
      'BT /F1 12 Tf',
      '1 0 0 1 50 750 Tm (PROJECT BRIEF) Tj',
      '1 0 0 1 50 720 Tm (Build a website) Tj',
      '1 0 0 1 340 720 Tm (Need by 20 Dec) Tj',
      '1 0 0 1 50 702 Tm (5 pages) Tj',
      '1 0 0 1 340 702 Tm (Budget: 5000 usd) Tj',
      'ET',
    ].join('\n');
    const bytes = makePdf([{ rawStream: stream }]);
    const { items, styles } = await inspectPdfContent(bytes);
    const extracted = await extractPdfBytes('two-column.pdf', bytes);

    // Current behavior interleaves left and right columns on the same baseline
    expect(extracted.text).toBe(
      'PROJECT BRIEF\nBuild a website Need by 20 Dec\n5 pages Budget: 5000 usd',
    );
    expect(Object.keys(styles).length).toBeGreaterThan(0);
    // PDF.js emits a wide synthetic spacer item (height=0, width > 100) across the column gutter
    const columnGapItem = items.find(i => i.str === ' ' && i.width > 100);
    expect(columnGapItem).toBeDefined();
    expect(columnGapItem?.height).toBe(0);
  });

  it('inspects decorative letter spacing via Tc and TJ arrays', async () => {
    const stream = [
      'BT /F1 12 Tf',
      '3 Tc 1 0 0 1 50 720 Tm (WEBSITE) Tj',
      '0 Tc 1 0 0 1 50 690 Tm [(W) -250 (E) -250 (B) -900 (P) -250 (A) -250 (G) -250 (E)] TJ',
      'ET',
    ].join('\n');
    const bytes = makePdf([{ rawStream: stream }]);
    const { items } = await inspectPdfContent(bytes);
    const extracted = await extractPdfBytes('letter-spaced.pdf', bytes);

    // Current PDF.js defaults insert spaces inside letter-spaced words when gap > 0.102 * fontSize
    expect(extracted.text).toBe('W E B S I T E\nW E B P A G E');
    expect(items[0]?.str).toBe('W E B S I T E');
    const wordGapItem = items.find(i => i.str === ' ' && i.height === 0);
    expect(wordGapItem?.width).toBeCloseTo(10.8, 1);
  });
});

describe('Phase 5 production PDF layout integration', () => {
  it('reconstructs two-column prose vertically without leaking internal layout telemetry warnings', async () => {
    const stream = [
      'BT /F1 12 Tf',
      '1 0 0 1 50 720 Tm (We want a modern website built) Tj 1 0 0 1 320 720 Tm (The launch deadline is 20 Dec) Tj',
      '1 0 0 1 50 702 Tm (for our studio with 5 core pages) Tj 1 0 0 1 320 702 Tm (and budget is 5000 usd total.) Tj',
      '1 0 0 1 50 684 Tm (and a contact form for inquiries.) Tj 1 0 0 1 320 684 Tm (We will send text and photos.) Tj',
      'ET',
    ].join('\n');
    const result = await extractPdfBytes('two-col-prose.pdf', makePdf([{ rawStream: stream }]));

    expect(ExtractionResultSchema.safeParse(result).success).toBe(true);
    expect(result.warnings).toEqual([]);
    expect(result.text).toBe(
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

  it('preserves row-wise ordering for key-value tables and colon-less wrapped tables', async () => {
    const kvStream = [
      'BT /F1 12 Tf',
      '1 0 0 1 50 720 Tm (Deliverable:) Tj 1 0 0 1 240 720 Tm (Website) Tj',
      '1 0 0 1 50 702 Tm (Pages:) Tj 1 0 0 1 240 702 Tm (5 pages) Tj',
      '1 0 0 1 50 684 Tm (Budget:) Tj 1 0 0 1 240 684 Tm (5000 usd) Tj',
      'ET',
    ].join('\n');
    const kvResult = await extractPdfBytes('kv.pdf', makePdf([{ rawStream: kvStream }]));
    expect(kvResult.warnings).toEqual([]);
    expect(kvResult.text).toBe('Deliverable: Website\nPages: 5 pages\nBudget: 5000 usd');

    const wrappedStream = [
      'BT /F1 12 Tf',
      '1 0 0 1 50 720 Tm (Deliverable) Tj 1 0 0 1 240 720 Tm (Full responsive marketing website for studio) Tj',
      '1 0 0 1 240 702 Tm (with contact form and blog) Tj',
      '1 0 0 1 50 684 Tm (Budget) Tj 1 0 0 1 240 684 Tm (5000 usd) Tj',
      'ET',
    ].join('\n');
    const wrappedResult = await extractPdfBytes('wrapped.pdf', makePdf([{ rawStream: wrappedStream }]));
    expect(wrappedResult.warnings).toEqual([]);
    expect(wrappedResult.text).toBe(
      'Deliverable Full responsive marketing website for studio\nwith contact form and blog\nBudget 5000 usd',
    );
  });

  it('handles mixed table + prose, disjoint gutters, and full-width header/footer around columns', async () => {
    const stream = [
      'BT /F1 12 Tf',
      '1 0 0 1 50 760 Tm (CLIENT BRIEF SUMMARY TABLE) Tj',
      '1 0 0 1 50 735 Tm (Scope:) Tj 1 0 0 1 190 735 Tm (Website) Tj',
      '1 0 0 1 50 717 Tm (Cost:) Tj 1 0 0 1 190 717 Tm (5000 usd) Tj',
      '1 0 0 1 50 685 Tm (SECTION TWO - TWO COLUMN DELIVERY NOTES AND PLAN) Tj',
      '1 0 0 1 50 655 Tm (We want a responsive layout built) Tj 1 0 0 1 310 655 Tm (Deadline is 20 December.) Tj',
      '1 0 0 1 50 637 Tm (for desktop and mobile screens.) Tj 1 0 0 1 310 637 Tm (All assets arrive Monday.) Tj',
      '1 0 0 1 50 50 Tm (Page 1 of 1 - Prepared locally without external servers) Tj',
      'ET',
    ].join('\n');
    const result = await extractPdfBytes('mixed-header-footer.pdf', makePdf([{ rawStream: stream }]));

    expect(result.warnings).toEqual([]);
    expect(result.text).toBe(
      [
        'CLIENT BRIEF SUMMARY TABLE',
        'Scope: Website',
        'Cost: 5000 usd',
        'SECTION TWO - TWO COLUMN DELIVERY NOTES AND PLAN',
        'We want a responsive layout built',
        'for desktop and mobile screens.',
        'Deadline is 20 December.',
        'All assets arrive Monday.',
        'Page 1 of 1 - Prepared locally without external servers',
      ].join('\n'),
    );
  });

  it('surfaces actionable letter-spacing warnings with page/line context and deduplicates repeated headers cleanly', async () => {
    const repeatedHeader =
      'BT /F1 12 Tf 3 Tc 1 0 0 1 50 760 Tm (CONFIDENTIAL) Tj 0 Tc 1 0 0 1 50 720 Tm (Build a website) Tj ET';
    const distinctPage2 =
      'BT /F1 12 Tf 3 Tc 1 0 0 1 50 760 Tm (CONFIDENTIAL) Tj 1 0 0 1 50 720 Tm (WEBSITE) Tj 0 Tc 1 0 0 1 50 684 Tm (5 pages due 20 Dec) Tj ET';
    const result = await extractPdfBytes('decorative.pdf', makePdf([
      { rawStream: repeatedHeader },
      { rawStream: distinctPage2 },
    ]));

    expect(result.text).toContain('C O N F I D E N T I A L');
    expect(result.text).toContain('W E B S I T E');
    // Repeated "C O N F I D E N T I A L" deduplicates into one warning preserving both Page 1 & Page 2 locations
    expect(result.warnings).toHaveLength(2);
    expect(result.warnings[0]).toContain('C O N F I D E N T I A L');
    expect(result.warnings[0]).toContain('Page 1 Line 1');
    expect(result.warnings[0]).toContain('Page 2 Line 1');
    expect(result.warnings[1]).toContain('Page 2, Line 2');
    expect(result.warnings[1]).toContain('W E B S I T E');
    for (const w of result.warnings) {
      expect(w).not.toMatch(/\bOCR\b/i);
    }
  });

  it('preserves silent stream-order fallback for rotated and Hebrew RTL PDFs without telemetry warnings', async () => {
    const rotated = await extractPdfBytes(
      'rotated.pdf',
      makePdf([{ rawStream: 'BT /F1 12 Tf 0 12 -12 0 300 400 Tm (DRAFT) Tj 1 0 0 1 50 720 Tm (Website 5000 usd) Tj ET' }]),
    );
    expect(rotated.warnings).toEqual([]);
    expect(rotated.text).toBe('DRAFT\nWebsite 5000 usd');

    const hebrew = await extractPdfBytes(
      'hebrew.pdf',
      makePdf(
        [{ rawStream: 'BT /F1 12 Tf 1 0 0 1 360 720 Tm (\\001\\002\\003\\004) Tj 1 0 0 1 80 720 Tm (Website 20 Dec) Tj ET' }],
        { toUnicode: { 1: '05E9', 2: '05DC', 3: '05D5', 4: '05DD' } },
      ),
    );
    expect(hebrew.warnings).toEqual([]);
    expect(hebrew.text).toMatch(/[\u0590-\u05FF]/);
    expect(hebrew.text).toContain('Website 20 Dec');
  });

  it('maintains valid UTF-16 page spans, provenance, and analyze() evidence quotes on reconstructed multi-page PDFs', async () => {
    const page1 = [
      'BT /F1 12 Tf',
      '1 0 0 1 50 720 Tm (We want a modern website built) Tj 1 0 0 1 320 720 Tm (Deadline is 20 Dec 2026) Tj',
      '1 0 0 1 50 702 Tm (with 5 core pages for clients.) Tj 1 0 0 1 320 702 Tm (Budget is 5000 usd total.) Tj',
      'ET',
    ].join('\n');
    const page2Blank = 'q 100 0 0 100 0 0 cm Q';
    const page3 = 'BT /F1 12 Tf 50 720 Tm (\\001 website \\002) Tj ET';

    const result = await extractPdfBytes(
      'provenance-reconstructed.pdf',
      makePdf(
        [{ rawStream: page1 }, { rawStream: page2Blank }, { rawStream: page3 }],
        { toUnicode: { 1: 'D83DDE00', 2: '20AC' } },
      ),
    );

    const provenance = provenanceFromExtraction(result, result.text);
    expect(provenance?.format).toBe('pdf');
    expect(provenance?.pdf?.pageCount).toBe(3);
    expect(result.metadata.pages![1]!.hasText).toBe(false);
    expect(result.warnings).toEqual([
      'Page 2 has no readable text (it may be blank or scanned; no OCR was performed).',
    ]);

    const analysis = analyze(result.text);
    for (const diag of analysis.diagnostics) {
      if (diag.quote) {
        expect(result.text.slice(diag.quote.start, diag.quote.end)).toBe(diag.quote.text);
        const pageSpan = provenance!.pdf!.pages.find(
          p => p.hasText && diag.quote!.start >= p.start && diag.quote!.end <= p.end,
        );
        expect(pageSpan).toBeDefined();
      }
    }

    const p3Start = provenance!.pdf!.pages[2]!.start;
    expect(result.text.slice(p3Start, p3Start + 2)).toBe('😀');
    expect(result.text.slice(p3Start + 3, p3Start + 10)).toBe('website');
  });

  it('extracts committed synthetic text-layer PDF fixture and rejects scanned-empty PDF fixture', async () => {
    const pdfBytes = new Uint8Array(readFileSync(resolve('tests/fixtures/import/request.pdf')));
    const result = await extractPdfBytes('request.pdf', pdfBytes);
    expect(ExtractionResultSchema.safeParse(result).success).toBe(true);
    expect(result.format).toBe('pdf');
    expect(result.trust).toBe('text-layer');
    expect(result.humanReviewed).toBe(false);
    expect(result.metadata.pageCount).toBe(2);
    expect(result.text).toContain('Build a modern website');
    expect(result.text).toContain('Need by 20 Dec');

    const emptyPdfBytes = new Uint8Array(readFileSync(resolve('tests/fixtures/import/scanned-empty.pdf')));
    await expect(extractPdfBytes('scanned-empty.pdf', emptyPdfBytes)).rejects.toThrow(/no readable text|scanned/i);
  });
});
