import { describe, expect, it } from 'vitest';
import { analyze } from '../../src/engine/analyze';

const STOP_WORDS = new Set(['with', 'which', 'i', 'the', 'for', 'this', 'is', 'to', 'a', 'an', 'and', 'or', 'be', 'it']);

describe('semantic engine property invariants', () => {
  const samples = [
    'build a music player website with 5 pages. Which is used to save music, download music, like music, play music. i need it to be completed before 25/12/2026. the budget for this website is 25k',
    'We need a website to upload, edit and delete photos. Five pages. Budget is ₹25k.',
    'website. 5 pages. five pages.',
    'website. ₹25k. 25000 rupees.',
    'website. 5 pages. 8 pages.',
    'website. include a blog. do not include a blog.',
    'website. maybe around five pages. a blog might be useful.',
  ];

  it('1. every emitted quote matches original source exactly', () => {
    for (const src of samples) {
      const res = analyze(src);
      for (const d of res.diagnostics) {
        if (d.quote) expect(src.slice(d.quote.start, d.quote.end)).toBe(d.quote.text);
      }
    }
  });

  it('2. every Confirmed field has at least one verified quote', () => {
    for (const src of samples) {
      const res = analyze(src);
      for (const field of res.brief.fields) {
        if (field.status === 'settled') {
          expect(field.evidenceIds.length).toBeGreaterThan(0);
          const matching = res.diagnostics.filter(d => field.evidenceIds.includes(d.id));
          expect(matching.length).toBeGreaterThan(0);
          for (const d of matching) expect(d.quote).toBeDefined();
        }
      }
    }
  });

  it('3. meaningless stop-word fragments never become BR-000 findings', () => {
    for (const src of samples) {
      const res = analyze(src);
      for (const d of res.diagnostics.filter(x => x.ruleId === 'BR-000')) {
        const lower = d.quote?.text.trim().toLowerCase() ?? '';
        expect(STOP_WORDS.has(lower)).toBe(false);
      }
    }
  });

  it('4. canonical normalization does not alter evidence offsets', () => {
    const src = 'website with five pages. budget is 25k. before 25/12/2026.';
    const res = analyze(src);
    for (const d of res.diagnostics) {
      if (d.quote) expect(src.slice(d.quote.start, d.quote.end)).toBe(d.quote.text);
    }
  });

  it('5. equivalent canonical values do not conflict', () => {
    expect(analyze('website. 5 pages. five pages.').conflicts).toHaveLength(0);
    expect(analyze('website. ₹25k. 25000 rupees.').conflicts).toHaveLength(0);
  });

  it('6. incompatible canonical values do conflict', () => {
    expect(analyze('website. 5 pages. 8 pages.').conflicts.some(c => c.slot === 'pages')).toBe(true);
    expect(analyze('website. budget is 25k. budget is $25k.').conflicts.some(c => c.slot === 'budget')).toBe(true);
  });

  it('7. reordering independent clauses preserves extracted slot values', () => {
    const a = analyze('build a music player website with 5 pages. i need it to be completed before 25/12/2026. the budget for this website is 25k.');
    const b = analyze('the budget for this website is 25k. i need it to be completed before 25/12/2026. build a music player website with 5 pages.');
    expect(a.settled).toBe(b.settled);
    expect(a.brief.fields.map(f => [f.slot, f.status])).toEqual(b.brief.fields.map(f => [f.slot, f.status]));
  });

  it('8. adding whitespace or changing line endings preserves semantic results while updating offsets', () => {
    const plain = 'website. 5 pages. budget is 25k.';
    const spaced = '  website.\r\n\r\n   5 pages.\r\n   budget is 25k.  ';
    const r1 = analyze(plain);
    const r2 = analyze(spaced);
    expect(r1.settled).toBe(r2.settled);
    expect(r1.brief.fields.map(f => f.status)).toEqual(r2.brief.fields.map(f => f.status));
    for (const d of r2.diagnostics) {
      if (d.quote) expect(spaced.slice(d.quote.start, d.quote.end)).toBe(d.quote.text);
    }
  });

  it('9. extraction does not depend on clause upload/appearance order for conflict detection', () => {
    const c1 = analyze('website. 5 pages. 8 pages.').conflicts;
    const c2 = analyze('website. 8 pages. 5 pages.').conflicts;
    expect(c1.map(c => c.slot)).toEqual(c2.map(c => c.slot));
  });

  it('10. negated and positive requirements remain distinguishable', () => {
    const pos = analyze('website with a blog.');
    const neg = analyze('website. do not add a blog.');
    expect(pos.diagnostics.some(d => d.slot === 'features' && d.polarity !== 'negated')).toBe(true);
    expect(neg.diagnostics.some(d => d.slot === 'features' && d.polarity === 'negated')).toBe(true);
  });
});
