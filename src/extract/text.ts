import { ExtractionResultSchema } from '../contract/schemas';
import type { ExtractionFormat, ExtractionResult } from '../contract/schemas';
import { MAX_INPUT } from '../worker-bridge/input';

export const MAX_FILE_BYTES = 1_000_000;
const utf8Decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

export function detectTextFileFormat(filename: string): 'txt' | 'md' {
  const lower = filename.trim().toLowerCase();
  if (lower.endsWith('.txt')) return 'txt';
  if (lower.endsWith('.md')) return 'md';
  throw new Error('Unsupported file type. Choose a .txt or .md file.');
}

export function detectLineEndings(text: string): ExtractionResult['metadata']['lineEndings'] {
  let hasCrlf = false;
  let hasLf = false;
  let hasCr = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\r') {
      if (text[i + 1] === '\n') {
        hasCrlf = true;
        i++;
      } else {
        hasCr = true;
      }
    } else if (ch === '\n') {
      hasLf = true;
    }
  }
  const kinds = Number(hasCrlf) + Number(hasLf) + Number(hasCr);
  if (kinds === 0) return 'none';
  if (kinds > 1) return 'mixed';
  if (hasCrlf) return 'crlf';
  if (hasLf) return 'lf';
  return 'cr';
}

export function assertFileSizeWithinLimit(byteLength: number): void {
  if (byteLength === 0) {
    throw new Error('Selected file is empty. Nothing was loaded.');
  }
  if (byteLength > MAX_FILE_BYTES) {
    throw new Error('Selected file is too large for the 1 MB / 50,000-character limit. Nothing was loaded.');
  }
}

export function assertExtractedTextWithinLimit(text: string, emptyMessage = 'Selected file has no readable text. Nothing was loaded.'): void {
  if (!text.trim()) {
    throw new Error(emptyMessage);
  }
  if (text.length > MAX_INPUT) {
    throw new Error(
      `Extracted text is ${text.length.toLocaleString('en-US')} characters, exceeding the ${MAX_INPUT.toLocaleString('en-US')}-character limit. Shorten the file or paste an excerpt; nothing was loaded.`,
    );
  }
}

/**
 * Decode UTF-8 .txt or .md bytes locally without trimming or altering wording/line endings
 * (except stripping an optional leading UTF-8 BOM). Rejects empty, binary, invalid UTF-8,
 * and >20,000 UTF-16 character files without truncation.
 */
export function extractTextBytes(filename: string, bytes: Uint8Array): ExtractionResult {
  const cleanName = filename.trim();
  if (!cleanName) throw new Error('File name is missing.');
  const format: ExtractionFormat = detectTextFileFormat(cleanName);

  assertFileSizeWithinLimit(bytes.byteLength);

  let decoded: string;
  try {
    decoded = utf8Decoder.decode(bytes);
  } catch {
    throw new Error('Could not decode file as UTF-8 text. Nothing was loaded.');
  }

  if (decoded.includes('\u0000')) {
    throw new Error('File appears to contain binary or non-UTF-8 data. Nothing was loaded.');
  }

  const bomStripped = decoded.startsWith('\uFEFF');
  const text = bomStripped ? decoded.slice(1) : decoded;

  assertExtractedTextWithinLimit(text);

  const lineEndings = detectLineEndings(text);
  const warnings: string[] = [];
  if (lineEndings === 'crlf' || lineEndings === 'cr' || lineEndings === 'mixed') {
    warnings.push('Line endings will be normalized to LF in the editor so source quote offsets remain aligned.');
  }

  return ExtractionResultSchema.parse({
    filename: cleanName,
    format,
    method: 'utf8-text',
    text,
    trust: 'text-layer',
    humanReviewed: false,
    metadata: {
      byteLength: bytes.byteLength,
      characterCount: text.length,
      bomStripped,
      lineEndings,
    },
    warnings,
  });
}

export async function extractTextFile(
  file: Pick<File, 'name' | 'size' | 'arrayBuffer'>,
): Promise<ExtractionResult> {
  const cleanName = file.name.trim();
  if (!cleanName) throw new Error('File name is missing.');
  detectTextFileFormat(cleanName);
  assertFileSizeWithinLimit(file.size);
  const buffer = await file.arrayBuffer();
  return extractTextBytes(cleanName, new Uint8Array(buffer));
}
