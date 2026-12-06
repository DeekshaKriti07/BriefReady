import type { ExtractionFormat, ExtractionResult } from '../contract/schemas';
import { extractDocxArrayBuffer } from './docx';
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

/**
 * Unified local-first file extraction entry point for TXT, MD, DOCX, and PDF.
 * Validates file name, extension, and 1 MB size limit before reading bytes.
 * Loads PDF.js dynamically only when a .pdf file is selected.
 */
export async function extractFile(
  file: Pick<File, 'name' | 'size' | 'arrayBuffer'>,
): Promise<ExtractionResult> {
  const cleanName = file.name.trim();
  if (!cleanName) throw new Error('File name is missing.');
  const format = detectFileFormat(cleanName);
  assertFileSizeWithinLimit(file.size);
  const buffer = await file.arrayBuffer();
  if (format === 'docx') {
    return extractDocxArrayBuffer(cleanName, buffer);
  }
  if (format === 'pdf') {
    const { extractPdfBytes }: { extractPdfBytes: typeof ExtractPdfBytes } = await import('./pdf');
    return extractPdfBytes(cleanName, new Uint8Array(buffer));
  }
  return extractTextBytes(cleanName, new Uint8Array(buffer));
}
