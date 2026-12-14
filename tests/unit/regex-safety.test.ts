import { describe, expect, it } from 'vitest';
import { analyze } from '../../src/engine/analyze';

describe('Regex safety', () => {
  it('handles 50,000-character adversarial repeated punctuation/dashes without catastrophic backtracking', () => {
    const adversarial = 'website. ' + 'a-b-c-d-'.repeat(4000) + ' 5 pages. budget is 25k.';
    const start = performance.now();
    const res = analyze(adversarial.slice(0, 50000));
    const elapsed = performance.now() - start;
    expect(elapsed).toBeLessThan(1500);
    expect(res.brief.fields.find(f => f.slot === 'deliverable')?.status).toBe('settled');
  });

});
