import {
  getDocument,
  GlobalWorkerOptions,
  InvalidPDFException,
  PasswordException,
  VerbosityLevel,
} from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfWorkerSrc from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { ExtractionResultSchema } from '../contract/schemas';
import type { ExtractionResult, PdfPageSpan } from '../contract/schemas';
import { MAX_INPUT } from '../worker-bridge/input';
import { reconstructPdfPageLayout, type LetterSpacingFinding, type PdfTextItem } from './pdf-layout';
import { assertExtractedTextWithinLimit, assertFileSizeWithinLimit, detectLineEndings } from './text';

export const MAX_PDF_PAGES = 100;
const PAGE_SEPARATOR = '\n\n';

function isLocalWorkerUrl(src: string): boolean {
  const trimmed = src.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  if (trimmed.startsWith('./')) return true;
  return trimmed.startsWith('file://');
}

export function configurePdfWorker(src = pdfWorkerSrc): string {
  if (!isLocalWorkerUrl(src)) {
    throw new Error('Remote or non-local PDF worker URLs are not permitted.');
  }
  GlobalWorkerOptions.workerSrc = src;
  return src;
}

function toPdfTextItems(items: ReadonlyArray<object>): PdfTextItem[] {
  const out: PdfTextItem[] = [];
  for (const item of items) {
    if ('str' in item && typeof item.str === 'string') {
      const raw = item as {
        str: string;
        dir?: unknown;
        width?: unknown;
        height?: unknown;
        transform?: unknown;
        fontName?: unknown;
        hasEOL?: unknown;
      };
      out.push({
        str: raw.str,
        dir: typeof raw.dir === 'string' ? raw.dir : 'ltr',
        width: typeof raw.width === 'number' ? raw.width : 0,
        height: typeof raw.height === 'number' ? raw.height : 0,
        transform: Array.isArray(raw.transform) ? raw.transform.map(Number) : [12, 0, 0, 12, 0, 0],
        fontName: typeof raw.fontName === 'string' ? raw.fontName : '',
        hasEOL: raw.hasEOL === true,
      });
    }
  }
  return out;
}

function formatLetterSpacingWarnings(findings: readonly LetterSpacingFinding[]): string[] {
  const grouped = new Map<string, Array<{ pageNumber: number; lineNumber: number }>>();
  const seenLocs = new Set<string>();

  for (const f of findings) {
    const pageNumber = f.pageNumber ?? 1;
    const lineNumber = f.lineNumber;
    const locKey = `${f.text}\0${pageNumber}\0${lineNumber}`;
    if (seenLocs.has(locKey)) continue;
    seenLocs.add(locKey);

    let list = grouped.get(f.text);
    if (!list) {
      list = [];
      grouped.set(f.text, list);
    }
    list.push({ pageNumber, lineNumber });
  }

  const out: string[] = [];
  for (const [text, locs] of grouped) {
    if (locs.length === 1) {
      const only = locs[0]!;
      out.push(
        `Page ${only.pageNumber}, Line ${only.lineNumber}: Decorative letter spacing detected ("${text}"); original spacing was preserved.`,
      );
    } else {
      const locSummary = locs.map(l => `Page ${l.pageNumber} Line ${l.lineNumber}`).join(', ');
      out.push(
        `Decorative letter spacing detected ("${text}") at ${locSummary}; original spacing was preserved.`,
      );
    }
  }
  return out;
}

function isKnownExtractionError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    error.message.includes('limit') ||
    error.message.includes('no readable text') ||
    error.message.includes('contains no pages')
  );
}

/**
 * Extract text locally from a .pdf byte array using the browser build of PDF.js.
 * Preserves per-page UTF-16 source spans, rejects encrypted/corrupt/oversized PDFs,
 * and never performs OCR or truncates extracted text.
 */
export async function extractPdfBytes(filename: string, bytes: Uint8Array): Promise<ExtractionResult> {
  const cleanName = filename.trim();
  if (!cleanName) throw new Error('File name is missing.');
  if (!cleanName.toLowerCase().endsWith('.pdf')) {
    throw new Error('Unsupported file type. Choose a .pdf file.');
  }

  const byteLength = bytes.byteLength;
  assertFileSizeWithinLimit(byteLength);
  configurePdfWorker();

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
    if (numPages <= 0) {
      throw new Error('Selected PDF contains no pages. Nothing was loaded.');
    }
    if (numPages > MAX_PDF_PAGES) {
      throw new Error(
        `Selected PDF has ${numPages} pages, exceeding the ${MAX_PDF_PAGES}-page limit. Nothing was loaded.`,
      );
    }

    let combined = '';
    let hasPreviousTextPage = false;
    const pages: PdfPageSpan[] = [];
    const warnings: string[] = [];
    const letterSpacingFindings: LetterSpacingFinding[] = [];

    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      const page = await doc.getPage(pageNum);
      try {
        const content = await page.getTextContent({ disableNormalization: false });
        const textItems = toPdfTextItems(content.items);
        const reconstructed = reconstructPdfPageLayout(textItems, { pageNumber: pageNum });
        letterSpacingFindings.push(...reconstructed.letterSpacingFindings);
        const pageText = reconstructed.text;
        if (pageText.trim().length > 0) {
          if (hasPreviousTextPage) {
            combined += PAGE_SEPARATOR;
          }
          const start = combined.length;
          combined += pageText;
          const end = combined.length;
          hasPreviousTextPage = true;
          pages.push({ page: pageNum, start, end, hasText: true });

          if (combined.length > MAX_INPUT) {
            assertExtractedTextWithinLimit(combined);
          }
        } else {
          const offset = combined.length;
          pages.push({ page: pageNum, start: offset, end: offset, hasText: false });
          warnings.push(`Page ${pageNum} has no readable text (it may be blank or scanned; no OCR was performed).`);
        }
      } finally {
        page.cleanup();
      }
    }

    assertExtractedTextWithinLimit(
      combined,
      'Selected PDF file has no readable text (it may be scanned or image-only; OCR is not enabled). Nothing was loaded.',
    );

    warnings.push(...formatLetterSpacingWarnings(letterSpacingFindings));

    const lineEndings = detectLineEndings(combined);
    if (lineEndings === 'crlf' || lineEndings === 'cr' || lineEndings === 'mixed') {
      warnings.push('Line endings will be normalized to LF in the editor so source quote offsets remain aligned.');
    }

    return ExtractionResultSchema.parse({
      filename: cleanName,
      format: 'pdf',
      method: 'pdfjs-text',
      text: combined,
      trust: 'text-layer',
      humanReviewed: false,
      metadata: {
        byteLength,
        characterCount: combined.length,
        bomStripped: false,
        lineEndings,
        pageCount: numPages,
        pages,
      },
      warnings,
    });
  } catch (error) {
    if (isKnownExtractionError(error)) {
      throw error;
    }
    const name = error instanceof Error ? error.name : '';
    if (error instanceof PasswordException || name === 'PasswordException') {
      throw new Error('This PDF is password-protected or encrypted. Unlock it before loading; nothing was loaded.');
    }
    if (error instanceof InvalidPDFException || name === 'InvalidPDFException') {
      throw new Error('Could not read PDF file. Make sure it is a valid, uncorrupted .pdf document; nothing was loaded.');
    }
    throw new Error('Could not read PDF file. Make sure it is a valid, uncorrupted .pdf document; nothing was loaded.');
  } finally {
    try {
      await doc?.cleanup();
    } catch {
      /* Ignore cleanup failure after extraction error. */
    }
    try {
      await loadingTask.destroy();
    } catch {
      /* Ignore loading-task teardown failure after extraction error. */
    }
  }
}

export async function extractPdfFile(
  file: Pick<File, 'name' | 'size' | 'arrayBuffer'>,
): Promise<ExtractionResult> {
  const cleanName = file.name.trim();
  if (!cleanName) throw new Error('File name is missing.');
  if (!cleanName.toLowerCase().endsWith('.pdf')) {
    throw new Error('Unsupported file type. Choose a .pdf file.');
  }
  assertFileSizeWithinLimit(file.size);
  const buffer = await file.arrayBuffer();
  return extractPdfBytes(cleanName, new Uint8Array(buffer));
}
