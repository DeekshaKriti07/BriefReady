import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { ExtractionResultSchema } from '../../src/contract/schemas';
import { analyze } from '../../src/engine/analyze';
import { extractTextBytes, extractTextFile } from '../../src/extract/text';

const encoder = new TextEncoder();

function makeFile(name: string, bytes: Uint8Array): Pick<File, 'name' | 'size' | 'arrayBuffer'> {
  return {
    name,
    size: bytes.byteLength,
    async arrayBuffer() {
      return bytes.slice().buffer;
    },
  };
}

describe('TXT and MD local file extraction', () => {
  it('extracts valid .txt files preserving leading/trailing whitespace and metadata', async () => {
    const raw = '  Build a modern website quickly  \n5 pages';
    const bytes = encoder.encode(raw);
    const result = await extractTextFile(makeFile('client-request.txt', bytes));

    expect(ExtractionResultSchema.safeParse(result).success).toBe(true);
    expect(result.filename).toBe('client-request.txt');
    expect(result.format).toBe('txt');
    expect(result.method).toBe('utf8-text');
    expect(result.trust).toBe('text-layer');
    expect(result.humanReviewed).toBe(false);
    expect(result.text).toBe(raw);
    expect(result.metadata).toEqual({
      byteLength: bytes.byteLength,
      characterCount: raw.length,
      bomStripped: false,
      lineEndings: 'lf',
    });
    expect(result.warnings).toEqual([]);
  });

  it('extracts .md files preserving raw Markdown syntax verbatim', async () => {
    const md = '# Website Brief\n\n- **Scope:** website\n- **Pages:** 5 pages\n';
    const bytes = encoder.encode(md);
    const result = await extractTextFile(makeFile('REQUEST.MD', bytes));

    expect(result.format).toBe('md');
    expect(result.text).toBe(md);
    const analysis = analyze(result.text);
    const deliverable = analysis.diagnostics.find(d => d.ruleId === 'BR-101');
    expect(deliverable?.quote).toBeDefined();
    expect(deliverable?.quote?.text).toBe('Website');
    expect(result.text.slice(deliverable!.quote!.start, deliverable!.quote!.end)).toBe(deliverable!.quote!.text);
  });

  it('strips an optional leading UTF-8 BOM while preserving the remaining text', () => {
    const body = 'website\n5 pages';
    const bodyBytes = encoder.encode(body);
    const withBom = new Uint8Array([0xef, 0xbb, 0xbf, ...bodyBytes]);
    const result = extractTextBytes('bom.txt', withBom);

    expect(result.text).toBe(body);
    expect(result.metadata.bomStripped).toBe(true);
    expect(result.metadata.byteLength).toBe(withBom.byteLength);
    expect(result.metadata.characterCount).toBe(body.length);
  });

  it('preserves Unicode and emoji UTF-16 offsets accurately', () => {
    const text = '😀 website\n5 pages';
    const bytes = encoder.encode(text);
    const result = extractTextBytes('emoji.md', bytes);

    expect(result.text).toBe(text);
    expect(result.metadata.byteLength).toBeGreaterThan(result.metadata.characterCount);
    const analysis = analyze(result.text);
    const deliverable = analysis.diagnostics.find(d => d.ruleId === 'BR-101');
    expect(deliverable?.quote).toEqual({ text: 'website', start: 3, end: 10 });
  });

  it('preserves CRLF in ExtractionResult and aligns canonical CodeMirror editor offsets', () => {
    const crlf = 'hey!\r\nwebsite\r\n5 pages';
    const result = extractTextBytes('crlf.txt', encoder.encode(crlf));

    expect(result.text).toBe(crlf);
    expect(result.metadata.lineEndings).toBe('crlf');
    expect(result.warnings.length).toBeGreaterThan(0);

    // CodeMirror internally normalizes CRLF to LF; reading canonical editor doc keeps offsets exact.
    const empty = EditorState.create({ doc: '' });
    const tr = empty.update({ changes: { from: 0, to: 0, insert: result.text } });
    const canonical = tr.state.doc.toString();
    expect(canonical).toBe('hey!\nwebsite\n5 pages');

    const analysis = analyze(canonical);
    for (const d of analysis.diagnostics) {
      if (d.quote) {
        expect(tr.state.doc.sliceString(d.quote.start, d.quote.end)).toBe(d.quote.text);
      }
    }
  });

  it('rejects empty, BOM-only, and whitespace-only files', async () => {
    await expect(extractTextFile(makeFile('empty.txt', new Uint8Array(0)))).rejects.toThrow(/empty/i);
    expect(() => extractTextBytes('bom-only.txt', new Uint8Array([0xef, 0xbb, 0xbf]))).toThrow(/no readable text/i);
    expect(() => extractTextBytes('spaces.md', encoder.encode('   \r\n\t '))).toThrow(/no readable text/i);
  });

  it('rejects invalid UTF-8 and binary NUL-byte payloads', () => {
    expect(() => extractTextBytes('bad.txt', new Uint8Array([0xff, 0xfe, 0xfd]))).toThrow(/UTF-8/i);
    expect(() => extractTextBytes('binary.txt', new Uint8Array([0x77, 0x65, 0x00, 0x62]))).toThrow(/binary/i);
  });

  it('accepts exactly 20,000 characters and rejects >20,000 characters without truncation', () => {
    const exact = 'a'.repeat(20_000);
    const ok = extractTextBytes('exact.txt', encoder.encode(exact));
    expect(ok.text).toHaveLength(20_000);

    const over = 'a'.repeat(20_001);
    expect(() => extractTextBytes('over.txt', encoder.encode(over))).toThrow(/20,001.*20,000/);

    expect(() => extractTextBytes('huge.txt', new Uint8Array(1_000_001))).toThrow(/too large/i);
  });

  it('rejects unsupported file types cleanly', async () => {
    for (const name of ['spec.pdf', 'brief.docx', 'image.png', 'data.json', 'README']) {
      await expect(extractTextFile(makeFile(name, encoder.encode('website')))).rejects.toThrow(
        /Unsupported file type/i,
      );
    }
  });

  it('enforces strict ExtractionResultSchema invariants', () => {
    const valid = extractTextBytes('ok.txt', encoder.encode('website'));
    expect(
      ExtractionResultSchema.safeParse({
        ...valid,
        metadata: { ...valid.metadata, characterCount: valid.metadata.characterCount + 1 },
      }).success,
    ).toBe(false);
    expect(ExtractionResultSchema.safeParse({ ...valid, extra: true }).success).toBe(false);
  });

  it('extracts committed synthetic TXT and MD import fixtures with exact offsets and humanReviewed=false', async () => {
    const txtBytes = new Uint8Array(readFileSync(resolve('tests/fixtures/import/request.txt')));
    const txt = await extractTextFile(makeFile('request.txt', txtBytes));
    expect(txt.format).toBe('txt');
    expect(txt.trust).toBe('text-layer');
    expect(txt.humanReviewed).toBe(false);
    expect(txt.text).toContain('Build a modern website');
    expect(txt.metadata.characterCount).toBe(txt.text.length);

    const mdBytes = new Uint8Array(readFileSync(resolve('tests/fixtures/import/request.md')));
    const md = await extractTextFile(makeFile('request.md', mdBytes));
    expect(md.format).toBe('md');
    expect(md.trust).toBe('text-layer');
    expect(md.humanReviewed).toBe(false);
    expect(md.text).toContain('Build a modern website');
    expect(md.metadata.characterCount).toBe(md.text.length);
  });
});
