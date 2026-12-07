import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  getDocument,
  GlobalWorkerOptions,
  VerbosityLevel,
} from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { ExtractionResultSchema } from '../../src/contract/schemas';
import type { ExtractionProvenance, ExtractionResult, PdfPageSpan } from '../../src/contract/schemas';
import { provenanceFromExtraction } from '../../src/ui/provenance';
import {
  reconstructPdfPageLayout,
  type PdfTextItem,
  type ReconstructedPageResult,
} from '../../src/extract/pdf-layout';

const PAGE_SEPARATOR = '\n\n';
const encoder = new TextEncoder();

export interface RealPdfPageSpec {
  lines?: string[];
  rawStream?: string;
}

/**
 * Deterministic in-memory PDF 1.4 byte generator used solely by tests.
 * Supports arbitrary raw content streams (Tm/Td/Tj/TJ/Tc/rotated CTM) and optional /ToUnicode CMaps.
 */
export function buildRealPdfBytes(
  pages: RealPdfPageSpec[],
  options: { toUnicode?: Record<number, string> } = {},
): Uint8Array {
  const objects: string[] = [];
  const addObj = (body: string): number => {
    objects.push(body);
    return objects.length;
  };

  const catalogId = addObj('');
  const pagesId = addObj('');

  let toUnicodeId: number | undefined;
  if (options.toUnicode && Object.keys(options.toUnicode).length > 0) {
    const entries = Object.entries(options.toUnicode)
      .map(([code, hex]) => `<${Number(code).toString(16).padStart(2, '0').toUpperCase()}> <${hex}>`)
      .join('\n');
    const cmap = [
      '/CIDInit /ProcSet findresource begin',
      '12 dict begin',
      'begincmap',
      '/CMapName /BriefReadyPhase4J def',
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
        const escaped = line.replaceAll('\\', '\\\\').replaceAll('(', '\\(').replaceAll(')', '\\)');
        ops.push(`1 0 0 1 50 ${y} Tm (${escaped}) Tj`);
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
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return encoder.encode(pdf);
}

export function legacyExtractPageText(items: ReadonlyArray<{ str?: string; hasEOL?: boolean }>): string {
  let out = '';
  for (const item of items) {
    if (typeof item.str !== 'string') continue;
    out += item.str;
    if (item.hasEOL) out += '\n';
  }
  return out.replace(/[\r\n]+$/, '');
}

export interface RealPdfPageAdapterReport {
  page: number;
  pdfjsItems: PdfTextItem[];
  legacyText: string;
  layoutResult: ReconstructedPageResult;
}

export interface RealPdfAdapterOutput {
  extractionResult: ExtractionResult;
  provenance: ExtractionProvenance | undefined;
  pageReports: RealPdfPageAdapterReport[];
}

function ensureLocalPdfWorkerForTests(): void {
  GlobalWorkerOptions.workerSrc = pathToFileURL(
    resolve('node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs'),
  ).href;
}

/**
 * Isolated Phase 4J test adapter:
 * Loads real PDF bytes through PDF.js, calls page.getTextContent(), filters real TextItems ('str' in item),
 * runs reconstructPdfPageLayout() per page, builds UTF-16 page spans matching production PAGE_SEPARATOR,
 * and validates ExtractionResultSchema & ExtractionProvenanceSchema without modifying src/.
 */
export async function extractPdfWithLayoutPrototype(
  filename: string,
  bytes: Uint8Array,
): Promise<RealPdfAdapterOutput> {
  ensureLocalPdfWorkerForTests();

  const loadingTask: PDFDocumentLoadingTask = getDocument({
    data: bytes.slice(),
    verbosity: VerbosityLevel.ERRORS,
    disableFontFace: true,
    useSystemFonts: false,
    useWorkerFetch: false,
    disableRange: true,
    disableStream: true,
    disableAutoFetch: true,
  });

  let doc: PDFDocumentProxy | undefined;
  try {
    doc = await loadingTask.promise;
    const numPages = doc.numPages;

    let combined = '';
    let hasPreviousTextPage = false;
    const pages: PdfPageSpan[] = [];
    const warnings: string[] = [];
    const pageReports: RealPdfPageAdapterReport[] = [];

    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      const page = await doc.getPage(pageNum);
      try {
        const content = await page.getTextContent({ disableNormalization: false });
        const pdfjsItems: PdfTextItem[] = [];
        for (const raw of content.items) {
          if ('str' in raw) {
            pdfjsItems.push({
              str: raw.str,
              dir: raw.dir,
              width: raw.width,
              height: raw.height,
              transform: raw.transform.map(Number),
              fontName: raw.fontName,
              hasEOL: raw.hasEOL,
            });
          }
        }

        const legacyText = legacyExtractPageText(pdfjsItems);
        const layoutResult = reconstructPdfPageLayout(pdfjsItems, { pageNumber: pageNum });
        const pageText = layoutResult.text;

        pageReports.push({
          page: pageNum,
          pdfjsItems,
          legacyText,
          layoutResult,
        });

        for (const finding of layoutResult.letterSpacingFindings) {
          warnings.push(`Page ${pageNum}, Line ${finding.lineNumber}: ${finding.reason}`);
        }

        if (pageText.trim().length > 0) {
          if (hasPreviousTextPage) {
            combined += PAGE_SEPARATOR;
          }
          const start = combined.length;
          combined += pageText;
          const end = combined.length;
          hasPreviousTextPage = true;
          pages.push({ page: pageNum, start, end, hasText: true });
        } else {
          const offset = combined.length;
          pages.push({ page: pageNum, start: offset, end: offset, hasText: false });
          warnings.push(`Page ${pageNum} has no readable text (it may be blank or scanned; no OCR was performed).`);
        }
      } finally {
        page.cleanup();
      }
    }

    const lineEndings = combined.includes('\r\n')
      ? 'crlf'
      : combined.includes('\r')
        ? 'cr'
        : combined.includes('\n')
          ? 'lf'
          : 'none';

    const extractionResult = ExtractionResultSchema.parse({
      filename,
      format: 'pdf',
      method: 'pdfjs-text',
      text: combined,
      trust: 'text-layer',
      humanReviewed: false,
      metadata: {
        byteLength: bytes.byteLength,
        characterCount: combined.length,
        bomStripped: false,
        lineEndings,
        pageCount: numPages,
        pages,
      },
      warnings,
    });

    const provenance = provenanceFromExtraction(extractionResult, extractionResult.text);
    return { extractionResult, provenance, pageReports };
  } finally {
    try {
      await doc?.cleanup();
    } catch {
      /* Ignore cleanup error. */
    }
    try {
      await loadingTask.destroy();
    } catch {
      /* Ignore teardown error. */
    }
  }
}
