import type { ExtractionFormat, ExtractionResult } from '../contract/schemas';
import { extractDocxArrayBuffer } from './docx';
import { assertFileSizeWithinLimit, extractTextBytes } from './text';

export function detectFileFormat(filename: string): ExtractionFormat {
  const lower = filename.trim().toLowerCase();
  if (lower.endsWith('.txt')) return 'txt';
  if (lower.endsWith('.md')) return 'md';
  if (lower.endsWith('.docx')) return 'docx';
  throw new Error('Unsupported file type. Choose a .txt, .md, or .docx file.');
}

/**
 * Unified local-first file extraction entry point for TXT, MD, and DOCX.
 * Validates file name, extension, and 1 MB size limit before reading bytes.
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
  return extractTextBytes(cleanName, new Uint8Array(buffer));
}
