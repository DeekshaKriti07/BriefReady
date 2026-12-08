import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { EditorState } from '@codemirror/state';
import { describe, expect, it, vi } from 'vitest';
import { ExtractionResultSchema } from '../../src/contract/schemas';
import { analyze } from '../../src/engine/analyze';
import { extractDocxArrayBuffer } from '../../src/extract/docx';
import { extractFile } from '../../src/extract/extract';

const encoder = new TextEncoder();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/** Build a deterministic, uncompressed (STORE) ZIP archive in memory with zero external helpers. */
function makeZip(entries: Array<[string, string | Uint8Array]>): ArrayBuffer {
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;

  for (const [name, content] of entries) {
    const n = encoder.encode(name);
    const d = typeof content === 'string' ? encoder.encode(content) : content;
    const crc = crc32(d);

    const local = new Uint8Array(30 + n.length + d.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, d.length, true);
    lv.setUint32(22, d.length, true);
    lv.setUint16(26, n.length, true);
    local.set(n, 30);
    local.set(d, 30 + n.length);
    locals.push(local);

    const central = new Uint8Array(46 + n.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, d.length, true);
    cv.setUint32(24, d.length, true);
    cv.setUint16(28, n.length, true);
    cv.setUint32(42, offset, true);
    central.set(n, 46);
    centrals.push(central);
    offset += local.length;
  }

  const cdSize = centrals.reduce((sum, c) => sum + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, offset, true);

  const out = new Uint8Array(offset + cdSize + 22);
  let pos = 0;
  for (const l of locals) {
    out.set(l, pos);
    pos += l.length;
  }
  for (const c of centrals) {
    out.set(c, pos);
    pos += c.length;
  }
  out.set(eocd, pos);
  return out.buffer;
}

function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function makeDocx(paragraphs: string[], extraBodyXml = ''): ArrayBuffer {
  const body =
    paragraphs.map(p => `<w:p><w:r><w:t>${escapeXml(p)}</w:t></w:r></w:p>`).join('') + extraBodyXml;
  return makeZip([
    [
      '[Content_Types].xml',
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
        '</Types>',
    ],
    [
      '_rels/.rels',
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
        '</Relationships>',
    ],
    [
      'word/document.xml',
      `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`,
    ],
  ]);
}

function makeFile(name: string, buffer: ArrayBuffer): Pick<File, 'name' | 'size' | 'arrayBuffer'> {
  return {
    name,
    size: buffer.byteLength,
    async arrayBuffer() {
      return buffer;
    },
  };
}

describe('DOCX local file extraction via Mammoth extractRawText', () => {
  it('extracts valid .docx files via unified extractFile and validates ExtractionResultSchema', async () => {
    const buffer = makeDocx(['Build a modern website quickly', '5 pages']);
    const result = await extractFile(makeFile('Client-Brief.DOCX', buffer));

    expect(ExtractionResultSchema.safeParse(result).success).toBe(true);
    expect(result.filename).toBe('Client-Brief.DOCX');
    expect(result.format).toBe('docx');
    expect(result.method).toBe('mammoth-raw-text');
    expect(result.trust).toBe('text-layer');
    expect(result.humanReviewed).toBe(false);
    expect(result.metadata).toEqual({
      byteLength: buffer.byteLength,
      characterCount: result.text.length,
      bomStripped: false,
      lineEndings: 'lf',
    });
    expect(result.text).toBe('Build a modern website quickly\n\n5 pages\n\n');
    expect(result.warnings).toEqual([]);
  });

  it('preserves Unicode and emoji UTF-16 offsets and paragraph separation', async () => {
    const buffer = makeDocx(['😀 website', '5 pages']);
    const result = await extractFile(makeFile('unicode.docx', buffer));

    expect(result.text).toBe('😀 website\n\n5 pages\n\n');
    const analysis = analyze(result.text);
    const deliverable = analysis.diagnostics.find(d => d.ruleId === 'BR-101');
    expect(deliverable?.quote).toEqual({ text: 'website', start: 3, end: 10 });

    const editorDoc = EditorState.create({ doc: result.text }).doc;
    for (const d of analysis.diagnostics) {
      if (d.quote) {
        expect(editorDoc.sliceString(d.quote.start, d.quote.end)).toBe(d.quote.text);
      }
    }
  });

  it('surfaces Mammoth warnings without treating them as confirmed requirements', async () => {
    const buffer = makeDocx(['website'], '<w:customUnknown/>');
    const result = await extractDocxArrayBuffer('warn.docx', buffer);

    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.warnings.some(w => w.includes('customUnknown'))).toBe(true);
    expect(result.text).toBe('website\n\n');
    const analysis = analyze(result.text);
    expect(analysis.settled).toBe(1);
    expect(analysis.diagnostics.some(d => d.quote?.text.includes('customUnknown'))).toBe(false);
  });

  it('rejects empty, whitespace-only, corrupt, and non-ZIP .docx files gracefully', async () => {
    await expect(extractFile(makeFile('empty.docx', new ArrayBuffer(0)))).rejects.toThrow(/empty/i);
    await expect(extractFile(makeFile('blank.docx', makeDocx(['   ', '\t'])))).rejects.toThrow(/no readable text/i);
    await expect(
      extractFile(makeFile('not-a-zip.docx', encoder.encode('plain text pretending to be docx').buffer)),
    ).rejects.toThrow(/valid, unencrypted \.docx/i);

    const valid = new Uint8Array(makeDocx(['website']));
    const truncated = valid.slice(0, Math.floor(valid.length / 2)).buffer;
    await expect(extractFile(makeFile('corrupt.docx', truncated))).rejects.toThrow(/valid, unencrypted \.docx/i);
  });

  it('enforces the 1 MB file size limit before reading bytes', async () => {
    const arrayBufferSpy = vi.fn(async () => new ArrayBuffer(0));
    await expect(
      extractFile({
        name: 'oversized.docx',
        size: 1_000_001,
        arrayBuffer: arrayBufferSpy,
      }),
    ).rejects.toThrow(/1 MB/i);
    expect(arrayBufferSpy).not.toHaveBeenCalled();
  });

  it('rejects DOCX extracted text exceeding 50,000 UTF-16 characters without truncation', async () => {
    // Mammoth appends "\n\n" to the paragraph, so 49,999 chars + "\n\n" = 50,001 UTF-16 units.
    const buffer = makeDocx(['a'.repeat(49_999)]);
    await expect(extractFile(makeFile('too-long.docx', buffer))).rejects.toThrow(/50,001.*50,000/);

    const exact = makeDocx(['a'.repeat(49_998)]);
    const ok = await extractFile(makeFile('exact.docx', exact));
    expect(ok.text).toHaveLength(50_000);
  });

  it('supports TXT and MD through unified extractFile without regressions', async () => {
    const txt = await extractFile(makeFile('req.txt', encoder.encode('website\n5 pages').buffer));
    expect(txt.format).toBe('txt');
    expect(txt.method).toBe('utf8-text');

    const md = await extractFile(makeFile('req.md', encoder.encode('# website\n\n5 pages').buffer));
    expect(md.format).toBe('md');
    expect(md.method).toBe('utf8-text');
  });

  it('extracts committed synthetic DOCX import fixture with humanReviewed=false', async () => {
    const bytes = readFileSync(resolve('tests/fixtures/import/request.docx'));
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    const result = await extractFile(makeFile('request.docx', buffer));
    expect(ExtractionResultSchema.safeParse(result).success).toBe(true);
    expect(result.format).toBe('docx');
    expect(result.method).toBe('mammoth-raw-text');
    expect(result.trust).toBe('text-layer');
    expect(result.humanReviewed).toBe(false);
    expect(result.text).toContain('Build a modern website');
  });
});
