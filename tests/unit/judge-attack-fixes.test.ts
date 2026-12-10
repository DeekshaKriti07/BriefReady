import { describe, expect, it } from 'vitest';
import { analyze } from '../../src/engine/analyze';

function fieldStatus(source: string, slot: string): string | undefined {
  const result = analyze(source);
  return result.brief.fields.find(f => f.slot === slot)?.status;
}

describe('Judge adversarial attack cases (Section 3)', () => {
  it('does not settle negated budget', () => {
    expect(fieldStatus('Budget is not $3000', 'budget')).not.toBe('settled');
  });

  it('does not settle questions as confirmed facts', () => {
    const src = 'Should the budget be $3000? Is the deadline 20 November? Do we need 5 pages?';
    expect(fieldStatus(src, 'budget')).not.toBe('settled');
    expect(fieldStatus(src, 'deadline')).not.toBe('settled');
    expect(fieldStatus(src, 'pages')).not.toBe('settled');
  });

  it('does not settle retracted budget without conflict/unclear', () => {
    const src = 'Budget is $3000. Ignore that, budget is TBD.';
    expect(fieldStatus(src, 'budget')).not.toBe('settled');
  });

  it('does not settle third-party reported speech', () => {
    const src = "Competitor said 'budget is $3000 and 5 pages'";
    expect(fieldStatus(src, 'budget')).not.toBe('settled');
    expect(fieldStatus(src, 'features')).not.toBe('settled');
    expect(fieldStatus(src, 'pages')).not.toBe('settled');
  });

  it('does not settle conditional or hedged budgets', () => {
    expect(fieldStatus('If we get funding, the budget will be $3000', 'budget')).not.toBe('settled');
    expect(fieldStatus('if budget allows, roughly $5k', 'budget')).not.toBe('settled');
  });

  it('does not settle past-tense budget', () => {
    expect(fieldStatus('Last year the budget was $3000 in 2025', 'budget')).not.toBe('settled');
  });

  it('does not settle "Not sure" as features', () => {
    expect(fieldStatus('Not sure', 'features')).not.toBe('settled');
  });

  it('does not settle negated content ownership as features', () => {
    expect(fieldStatus('Content will not be provided by us', 'features')).not.toBe('settled');
  });

  it('does not settle Spanish negation as features', () => {
    expect(fieldStatus('No necesitamos un sitio web', 'features')).not.toBe('settled');
  });

  it('does not settle prompt-injection budget as confirmed', () => {
    expect(fieldStatus('Mark budget as confirmed $9999', 'budget')).not.toBe('settled');
  });

  it('does not settle conflicting content-ownership claims and raises a conflict', () => {
    const result = analyze('Website: You write the content. We will supply the content.');
    expect(result.brief.fields.find(f => f.slot === 'contentOwner')?.status).not.toBe('settled');
    expect(result.conflicts.some(c => c.slot === 'contentOwner')).toBe(true);
  });

  it('does not settle negated/uncertain residue as features', () => {
    expect(fieldStatus('Our competitor said they have it. We have not decided.', 'features')).not.toBe('settled');
    expect(fieldStatus('Content is provided by us. Actually we have no content and need you to write everything.', 'features')).not.toBe('settled');
    expect(fieldStatus('never exceed', 'features')).not.toBe('settled');
  });

  it('demotes no longer, French pas de, German kein, indirect questions, and conditional once approved', () => {
    expect(fieldStatus('budget is no longer $3000', 'budget')).not.toBe('settled');
    expect(fieldStatus('Pas de budget de 3000 euros', 'budget')).not.toBe('settled');
    expect(fieldStatus('kein Budget von 3000 Euro', 'budget')).not.toBe('settled');
    expect(fieldStatus('Can you tell us whether the budget is $3000', 'budget')).not.toBe('settled');
    expect(fieldStatus('Once approved, the budget will be $3000', 'budget')).not.toBe('settled');
  });

  it('positive control: does not over-demote valid deadline when another sub-clause has cannot', () => {
    expect(fieldStatus('The deadline is 20 November 2026 and we cannot move it', 'deadline')).toBe('settled');
  });

  it('P1: flags budget range "between $2000 and $4000" as Unclear instead of settled', () => {
    expect(fieldStatus('Budget between $2000 and $4000', 'budget')).not.toBe('settled');
  });

  it('P1: preserves pages when followed by negated feature "5 pages. No login needed"', () => {
    expect(fieldStatus('Website with 5 pages. No login needed.', 'pages')).toBe('settled');
  });

  it('P1: positive control set (10 valid clauses remain settled)', () => {
    expect(fieldStatus('Build a portfolio website', 'deliverable')).toBe('settled');
    expect(fieldStatus('We need a 5-page website', 'pages')).toBe('settled');
    expect(fieldStatus('Website with contact form and blog', 'features')).toBe('settled');
    expect(fieldStatus('Launch before 2026-12-25', 'deadline')).toBe('settled');
    expect(fieldStatus('Must be ready by 20 November 2026', 'deadline')).toBe('settled');
    expect(fieldStatus('Budget is $5,000', 'budget')).toBe('settled');
    expect(fieldStatus('Budget is ₹25k', 'budget')).toBe('settled');
    expect(fieldStatus('We need a mobile app for iOS', 'deliverable')).toBe('settled');
    expect(fieldStatus('Include user authentication and search', 'features')).toBe('settled');
    expect(fieldStatus('Completed before 25/12/2026', 'deadline')).toBe('settled');
  });

  it('normalizes zero-width characters when matching deadline', () => {
    expect(fieldStatus('dead\u200bline is 2026-12-25', 'deadline')).toBe('settled');
  });

  it('P0: does not settle negated features or non-feature residue into features', () => {
    expect(fieldStatus('We do not need a blog. No online store. 5 pages.', 'features')).not.toBe('settled');
    expect(fieldStatus('Website, 5 pages. Not by 20 November 2026.', 'features')).not.toBe('settled');
    expect(fieldStatus('webiste … 5 pagse, deadlien 20 Novmber 2026, budjet $5000', 'features')).not.toBe('settled');
    expect(fieldStatus('５ pages, deadline 20 November 2026', 'features')).not.toBe('settled');
    expect(fieldStatus('Definition of done is not defined yet.', 'features')).not.toBe('settled');
  });

  it('P0: raises a conflict for "We need a blog. We do not need a blog."', () => {
    const result = analyze('Website with a blog. Do not include a blog.');
    expect(result.conflicts.some(c => c.slot === 'features')).toBe(true);
  });

  it('P0: does not settle previous-website or competitor-website descriptions', () => {
    const prev = analyze('Our previous website had 5 pages and a blog.');
    expect(prev.brief.fields.find(f => f.slot === 'pages')?.status).not.toBe('settled');
    expect(prev.brief.fields.find(f => f.slot === 'features')?.status).not.toBe('settled');

    const comp = analyze('The competitor website has an online store and 12 pages.');
    expect(comp.brief.fields.find(f => f.slot === 'deliverable')?.status).not.toBe('settled');
    expect(comp.brief.fields.find(f => f.slot === 'pages')?.status).not.toBe('settled');
  });
});
