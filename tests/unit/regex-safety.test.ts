import { describe, expect, it, vi } from 'vitest';
import { analyze } from '../../src/engine/analyze';
import { startHistory } from '../../src/history/session-history';
import { saveSession, loadSavedSession } from '../../src/ui/storage';

describe('Phase 7 regex safety and localStorage quota/corruption resilience', () => {
  it('handles 50,000-character adversarial repeated punctuation/dashes without catastrophic backtracking', () => {
    const adversarial = 'website. ' + 'a-b-c-d-'.repeat(4000) + ' 5 pages. budget is 25k.';
    const start = performance.now();
    const res = analyze(adversarial.slice(0, 50000));
    const elapsed = performance.now() - start;
    expect(elapsed).toBeLessThan(1500);
    expect(res.brief.fields.find(f => f.slot === 'deliverable')?.status).toBe('settled');
  });

  it('handles localStorage QuotaExceededError gracefully without throwing', () => {
    const storage = {
      getItem: vi.fn(() => null),
      setItem: vi.fn(() => { throw new DOMException('Quota exceeded', 'QuotaExceededError'); }),
      removeItem: vi.fn(),
    };
    vi.stubGlobal('localStorage', storage);
    const analysis = analyze('website');
    expect(() => saveSession({
      version: 1,
      sourceText: 'website',
      options: { declaredProjectType: 'auto' },
      baseAnalysis: analysis,
      sessionHistory: startHistory(analysis),
      decisionHistory: [],
      transitionIndex: 0,
      acceptedSources: [],
      onboardingDismissed: false,
      isDemo: false,
    })).not.toThrow();
    expect(loadSavedSession()).toBeUndefined();
    vi.unstubAllGlobals();
  });
});
