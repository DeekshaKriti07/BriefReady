import mammoth from 'mammoth/mammoth.browser.js';
import { ExtractionResultSchema } from '../contract/schemas';
import type { ExtractionResult } from '../contract/schemas';
import { assertExtractedTextWithinLimit, assertFileSizeWithinLimit, detectLineEndings } from './text';

type MammothApi = typeof import('mammoth');
type MammothModule = {
  extractRawText?: MammothApi['extractRawText'];
  default?: { extractRawText?: MammothApi['extractRawText'] };
};

const MAX_ZIP_ENTRIES = 500;
const MAX_ZIP_UNCOMPRESSED_BYTES = 20 * 1024 * 1024;
const MAX_ZIP_COMPRESSION_RATIO = 100;

/**
 * Inspect ZIP Central Directory headers before Mammoth decompresses anything
 * to reject decompression bombs / excessive entry counts.
 */
export function assertSafeZipArchive(arrayBuffer: ArrayBuffer): void {
  const bytes = new Uint8Array(arrayBuffer);
  if (bytes.byteLength < 22 || bytes[0] !== 0x50 || bytes[1] !== 0x4b || bytes[2] !== 0x03 || bytes[3] !== 0x04) {
    throw new Error('Could not read DOCX file. Make sure it is a valid, unencrypted .docx archive; nothing was loaded.');
  }
  const view = new DataView(arrayBuffer);
  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.byteLength - 65557);
  for (let i = bytes.byteLength - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) return;
  const totalEntries = view.getUint16(eocdOffset + 10, true);
  if (totalEntries > MAX_ZIP_ENTRIES) {
    throw new Error('DOCX archive contains too many entries and was rejected for safety.');
  }
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  let cursor = cdOffset;
  let totalUncompressed = 0;
  for (let i = 0; i < totalEntries && cursor + 46 <= bytes.byteLength; i++) {
    if (view.getUint32(cursor, true) !== 0x02014b50) break;
    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    totalUncompressed += uncompressedSize;
    if (
      totalUncompressed > MAX_ZIP_UNCOMPRESSED_BYTES ||
      (uncompressedSize > 1024 * 1024 && compressedSize > 0 && uncompressedSize / compressedSize > MAX_ZIP_COMPRESSION_RATIO)
    ) {
      throw new Error('DOCX archive exceeds safe decompression limits and was rejected.');
    }
    cursor += 46 + nameLen + extraLen + commentLen;
  }
}

function getExtractRawText(): MammothApi['extractRawText'] {
  const mod = mammoth as unknown as MammothModule;
  const fn = mod.extractRawText ?? mod.default?.extractRawText;
  if (typeof fn !== 'function') {
    throw new Error('DOCX raw-text extractor is unavailable in this environment.');
  }
  return fn;
}

/**
 * Extract raw text from a .docx ArrayBuffer locally in the browser using Mammoth's
 * browser-compatible extractRawText({ arrayBuffer }) API (never HTML conversion).
 */
export async function extractDocxArrayBuffer(
  filename: string,
  arrayBuffer: ArrayBuffer,
): Promise<ExtractionResult> {
  const cleanName = filename.trim();
  if (!cleanName) throw new Error('File name is missing.');
  if (!cleanName.toLowerCase().endsWith('.docx')) {
    throw new Error('Unsupported file type. Choose a .docx file.');
  }
  assertFileSizeWithinLimit(arrayBuffer.byteLength);
  assertSafeZipArchive(arrayBuffer);

  const extractRawText = getExtractRawText();
  let raw: Awaited<ReturnType<typeof mammoth.extractRawText>>;
  try {
    raw = await extractRawText({ arrayBuffer });
  } catch {
    throw new Error('Could not read DOCX file. Make sure it is a valid, unencrypted .docx archive; nothing was loaded.');
  }

  const text = raw.value;
  assertExtractedTextWithinLimit(text, 'Selected DOCX file has no readable text. Nothing was loaded.');

  const lineEndings = detectLineEndings(text);
  const warnings = Array.from(
    new Set(
      raw.messages
        .map(msg => (msg.type === 'error' ? `DOCX extraction notice: ${msg.message}` : msg.message).trim())
        .filter(Boolean),
    ),
  );
  if (lineEndings === 'crlf' || lineEndings === 'cr' || lineEndings === 'mixed') {
    warnings.push('Line endings will be normalized to LF in the editor so source quote offsets remain aligned.');
  }

  return ExtractionResultSchema.parse({
    filename: cleanName,
    format: 'docx',
    method: 'mammoth-raw-text',
    text,
    trust: 'text-layer',
    humanReviewed: false,
    metadata: {
      byteLength: arrayBuffer.byteLength,
      characterCount: text.length,
      bomStripped: false,
      lineEndings,
    },
    warnings,
  });
}

export async function extractDocxFile(
  file: Pick<File, 'name' | 'size' | 'arrayBuffer'>,
): Promise<ExtractionResult> {
  const cleanName = file.name.trim();
  if (!cleanName) throw new Error('File name is missing.');
  if (!cleanName.toLowerCase().endsWith('.docx')) {
    throw new Error('Unsupported file type. Choose a .docx file.');
  }
  assertFileSizeWithinLimit(file.size);
  const arrayBuffer = await file.arrayBuffer();
  return extractDocxArrayBuffer(cleanName, arrayBuffer);
}
