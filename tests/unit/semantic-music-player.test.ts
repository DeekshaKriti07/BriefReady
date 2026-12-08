import { describe, expect, it } from 'vitest';
import { analyze } from '../../src/engine/analyze';

const MUSIC_PLAYER_REQUEST =
  'build a music player website with 5 pages. Which is used to save music, download music, like music, play music. i need it to be completed before 25/12/2026. the budget for this website is 25k';

describe('clause-aware semantic extraction (music player regression)', () => {
  it('extracts deliverable, pages=5, 4 features, deadline=2026-12-25 (before), budget=25000 (currency unknown), and misses owner/done without BR-000 fragment noise', () => {
    const result = analyze(MUSIC_PLAYER_REQUEST);

    // 1. Deliverable
    const deliverable = result.brief.fields.find(f => f.slot === 'deliverable');
    expect(deliverable?.status).toBe('settled');
    expect(deliverable?.value.toLowerCase()).toContain('music player website');

    // 2. Pages = 5
    const pages = result.brief.fields.find(f => f.slot === 'pages');
    expect(pages?.status).toBe('settled');
    expect(pages?.value).toBe('5 pages');
    const pagesDiag = result.diagnostics.find(d => d.slot === 'pages' && d.status === 'ok');
    expect(pagesDiag?.canonicalValue).toBe('5');

    // 3. Features: save, download, like, play music with verified quotes
    const features = result.brief.fields.find(f => f.slot === 'features');
    expect(features?.status).toBe('settled');
    const featureDiags = result.diagnostics.filter(d => d.slot === 'features' && d.status === 'ok');
    const featureTexts = featureDiags.map(d => d.quote?.text.toLowerCase());
    expect(featureTexts).toEqual(
      expect.arrayContaining(['save music', 'download music', 'like music', 'play music']),
    );
    expect(features?.evidenceIds.length).toBeGreaterThanOrEqual(4);

    // 4. Deadline: canonical 2026-12-25, before semantics, original quote
    const deadline = result.brief.fields.find(f => f.slot === 'deadline');
    expect(deadline?.status).toBe('settled');
    const deadlineDiag = result.diagnostics.find(d => d.slot === 'deadline' && d.status === 'ok');
    expect(deadlineDiag?.canonicalValue).toBe('2026-12-25');
    expect(deadlineDiag?.constraint).toBe('before');
    expect(deadlineDiag?.quote?.text).toContain('25/12/2026');

    // 5. Budget: canonical 25000, currency unknown
    const budget = result.brief.fields.find(f => f.slot === 'budget');
    expect(budget?.status).toBe('settled');
    const budgetDiag = result.diagnostics.find(d => d.slot === 'budget' && d.status === 'ok');
    expect(budgetDiag?.canonicalValue).toBe('25000');
    expect(budgetDiag?.currency).toBe('UNKNOWN');

    // 6. Content owner & Definition of done remain missing
    expect(result.brief.fields.find(f => f.slot === 'contentOwner')?.status).toBe('unresolved');
    expect(result.brief.fields.find(f => f.slot === 'done')?.status).toBe('unresolved');

    // 7. No BR-000 for grammatical glue / stop words / fragments
    const br000 = result.diagnostics.filter(d => d.ruleId === 'BR-000');
    for (const residue of br000) {
      const txt = residue.quote?.text.trim().toLowerCase() ?? '';
      expect(['with', 'which', 'i', 'the', 'for', 'is', 'this']).not.toContain(txt);
    }
    expect(br000).toHaveLength(0);

    // 8. Every confirmed quote verifies against source
    for (const d of result.diagnostics) {
      if (d.quote) {
        expect(MUSIC_PLAYER_REQUEST.slice(d.quote.start, d.quote.end)).toBe(d.quote.text);
      }
    }

    // 9. Blockers are only real missing decisions, not segmentation debris
    expect(result.blockers).toEqual(expect.arrayContaining(['contentOwner', 'done']));
    expect(result.blockers.some(b => b.startsWith('BR-000:'))).toBe(false);
  });

  it('infers normalized shared-object features while keeping exact contiguous quotes', () => {
    const src = 'We need a website to upload, edit and delete photos.';
    const result = analyze(src);
    const featureDiags = result.diagnostics.filter(d => d.slot === 'features' && d.status === 'ok');
    expect(featureDiags.map(d => d.canonicalValue)).toEqual(
      expect.arrayContaining(['upload photos', 'edit photos', 'delete photos']),
    );
    for (const d of featureDiags) {
      expect(d.quote).toBeDefined();
      expect(src.slice(d.quote!.start, d.quote!.end)).toBe(d.quote!.text);
    }
  });
});
