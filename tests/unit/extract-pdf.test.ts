import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { getDocument, GlobalWorkerOptions, VerbosityLevel } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { describe, expect, it, vi } from 'vitest';
import { ExtractionResultSchema } from '../../src/contract/schemas';
import { analyze } from '../../src/engine/analyze';
import { extractFile } from '../../src/extract/extract';
import { configurePdfWorker, extractPdfBytes, MAX_PDF_PAGES } from '../../src/extract/pdf';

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

  it('rejects extracted PDF text exceeding 20,000 UTF-16 characters without truncation', async () => {
    const linesPerPage = Array.from({ length: 25 }, () => 'a'.repeat(45));
    const pages = Array.from({ length: 20 }, () => ({ lines: linesPerPage }));
    const overText = makePdf(pages);
    await expect(extractPdfBytes('over-20k.pdf', overText)).rejects.toThrow(/exceeding the 20,000-character limit/);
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
