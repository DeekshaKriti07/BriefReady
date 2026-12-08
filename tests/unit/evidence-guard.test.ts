import { describe, expect, it } from 'vitest';
import { assertEvidence, tryAssertEvidence, type EvidenceSource } from '../../src/engine/evidence-guard';
import { compile } from '../../src/compiler/compile';
import { analyze, loadPack } from '../../src/engine/analyze';

function makeSource(text: string, eligibility: EvidenceSource['eligibility'] = 'accepted'): EvidenceSource {
  return { id: 'src:request:1', text, eligibility };
}

describe('central source-aware evidence guard (assertEvidence)', () => {
  it('passes valid exact evidence with computed line and paragraph', () => {
    const source = makeSource('Build a website.\n\n5 pages needed.');
    const verified = assertEvidence(source, {
      sourceId: 'src:request:1',
      quote: { text: '5 pages', start: 18, end: 25 },
    });
    expect(verified).toEqual({
      sourceId: 'src:request:1',
      quote: { text: '5 pages', start: 18, end: 25 },
      line: 3,
      paragraph: 2,
    });
  });

  it('rejects shifted offsets, wrong-occurrence quotes, paraphrases, and one-character mutations', () => {
    const source = makeSource('website. 5 pages. 5 pages.');
    expect(() =>
      assertEvidence(source, {
        sourceId: 'src:request:1',
        quote: { text: '5 pages', start: 10, end: 17 },
      }),
    ).toThrow();

    expect(() =>
      assertEvidence(source, {
        sourceId: 'src:request:1',
        quote: { text: '5 pages', start: 9, end: 16 },
        line: 2,
      }),
    ).toThrow();

    expect(() =>
      assertEvidence(source, {
        sourceId: 'src:request:1',
        quote: { text: 'five pages', start: 9, end: 19 },
      }),
    ).toThrow();

    expect(() =>
      assertEvidence(source, {
        sourceId: 'src:request:1',
        quote: { text: '5 pagez', start: 9, end: 16 },
      }),
    ).toThrow();
  });

  it('rejects pending_review, rejected, and needs_review sources and accepts only accepted sources', () => {
    const text = 'website. 5 pages.';
    for (const eligibility of ['pending_review', 'rejected', 'needs_review'] as const) {
      expect(() =>
        assertEvidence(makeSource(text, eligibility), {
          sourceId: 'src:request:1',
          quote: { text: 'website', start: 0, end: 7 },
        }),
      ).toThrow();
    }
    const ok = assertEvidence(makeSource(text, 'accepted'), {
      sourceId: 'src:request:1',
      quote: { text: 'website', start: 0, end: 7 },
    });
    expect(ok.quote.text).toBe('website');
  });

  it('preserves UTF-16 offsets for emoji and RTL text and computes CRLF line numbers accurately', () => {
    const text = '😀 website\r\nمرحبا\r\n5 pages';
    const start = text.indexOf('5 pages');
    const verified = assertEvidence(makeSource(text), {
      sourceId: 'src:request:1',
      quote: { text: '5 pages', start, end: start + 7 },
    });
    expect(verified.line).toBe(3);
    expect(text.slice(verified.quote.start, verified.quote.end)).toBe('5 pages');
  });

  it('preserves PDF page numbers from source metadata', () => {
    const text = 'website\n\n5 pages';
    const source: EvidenceSource = {
      id: 'src:pdf:1',
      text,
      eligibility: 'accepted',
      pages: [
        { page: 1, start: 0, end: 7, hasText: true },
        { page: 2, start: 9, end: 16, hasText: true },
      ],
    };
    const verified = assertEvidence(source, {
      sourceId: 'src:pdf:1',
      quote: { text: '5 pages', start: 9, end: 16 },
    });
    expect(verified.pages).toEqual([2]);
  });

  it('downgrades tampered evidence to unresolved in compile() without crashing', () => {
    const base = analyze('website. 5 pages.');
    const tampered = base.diagnostics.map(d =>
      d.slot === 'pages' && d.quote ? { ...d, quote: { ...d.quote, text: '9 pages' } } : d,
    );
    const brief = compile(loadPack('website'), tampered, base.conflicts, makeSource(base.source));
    expect(brief.fields.find(f => f.slot === 'pages')).toEqual({
      slot: 'pages',
      status: 'unresolved',
      value: 'To be confirmed',
      evidenceIds: [],
    });
    expect(tryAssertEvidence(makeSource(base.source, 'pending_review'), {
      sourceId: 'src:request:1',
      quote: { text: 'website', start: 0, end: 7 },
    })).toBeUndefined();
  });
});
