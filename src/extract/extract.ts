import type { ExtractionFormat, ExtractionResult } from '../contract/schemas';
import type { extractDocxArrayBuffer as ExtractDocxArrayBuffer } from './docx';
import type { extractPdfBytes as ExtractPdfBytes } from './pdf';
import { assertFileSizeWithinLimit, extractTextBytes } from './text';

export function detectFileFormat(filename: string): ExtractionFormat {
  const lower = filename.trim().toLowerCase();
  if (lower.endsWith('.txt')) return 'txt';
  if (lower.endsWith('.md')) return 'md';
  if (lower.endsWith('.docx')) return 'docx';
  if (lower.endsWith('.pdf')) return 'pdf';
  throw new Error('Unsupported file type. Choose a .txt, .md, .docx, or .pdf file.');
}

const allowedMimesByFormat: Record<ExtractionFormat, readonly string[]> = {
  txt: ['text/plain', 'application/octet-stream'],
  md: ['text/markdown', 'text/x-markdown', 'text/plain', 'application/octet-stream'],
  docx: [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/zip',
    'application/octet-stream',
  ],
  pdf: ['application/pdf', 'application/x-pdf', 'application/octet-stream'],
};

export function assertMimeMatchesFormat(format: ExtractionFormat, mimeType?: string): void {
  const normalized = mimeType?.trim().toLowerCase();
  if (!normalized) return;
  if (!allowedMimesByFormat[format].includes(normalized)) {
    throw new Error(`File MIME type (${normalized}) does not match .${format}; nothing was loaded.`);
  }
}

/**
 * Unified local-first file extraction entry point for TXT, MD, DOCX, and PDF.
 * Validates file name, extension, MIME type, and size limit before reading bytes.
 * Loads Mammoth and PDF.js dynamically only when needed.
 */
export async function extractFile(
  file: Pick<File, 'name' | 'size' | 'arrayBuffer'> & { type?: string },
): Promise<ExtractionResult> {
  const cleanName = file.name.trim();
  if (!cleanName) throw new Error('File name is missing.');
  const format = detectFileFormat(cleanName);
  assertMimeMatchesFormat(format, file.type);
  assertFileSizeWithinLimit(file.size);
  const buffer = await file.arrayBuffer();
  if (format === 'docx') {
    const { extractDocxArrayBuffer }: { extractDocxArrayBuffer: typeof ExtractDocxArrayBuffer } = await import('./docx');
    return extractDocxArrayBuffer(cleanName, buffer);
  }
  if (format === 'pdf') {
    const { extractPdfBytes }: { extractPdfBytes: typeof ExtractPdfBytes } = await import('./pdf');
    return extractPdfBytes(cleanName, new Uint8Array(buffer));
  }
  return extractTextBytes(cleanName, new Uint8Array(buffer));
}
