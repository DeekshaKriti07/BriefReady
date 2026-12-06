import mammoth from 'mammoth/mammoth.browser.js';
import { ExtractionResultSchema } from '../contract/schemas';
import type { ExtractionResult } from '../contract/schemas';
import { assertExtractedTextWithinLimit, assertFileSizeWithinLimit, detectLineEndings } from './text';

type MammothApi = typeof import('mammoth');
type MammothModule = {
  extractRawText?: MammothApi['extractRawText'];
  default?: { extractRawText?: MammothApi['extractRawText'] };
};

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
