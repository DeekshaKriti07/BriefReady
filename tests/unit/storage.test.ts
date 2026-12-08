import { describe, expect, it, beforeEach } from 'vitest';
import { analyze } from '../../src/engine/analyze';
import { startHistory } from '../../src/history/session-history';
import { clearSavedSession, loadSavedSession, saveSession, STORAGE_KEY } from '../../src/ui/storage';

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string) { return this.map.get(k) ?? null; }
  setItem(k: string, v: string) { this.map.set(k, v); }
  removeItem(k: string) { this.map.delete(k); }
  clear() { this.map.clear(); }
}

describe('versioned localStorage persistence', () => {
  beforeEach(() => {
    (globalThis as unknown as { localStorage: Storage }).localStorage = new MemoryStorage() as unknown as Storage;
  });

  it('saves and restores valid session state without raw binary files', () => {
    const analysis = analyze('website. 5 pages.');
    saveSession({
      version: 1,
      sourceText: analysis.source,
      options: { declaredProjectType: 'auto' },
      baseAnalysis: analysis,
      analysis,
      decisionHistory: [],
      sessionHistory: startHistory(analysis),
      transitionIndex: 0,
      acceptedSources: [{ id: 'src:request:1', role: 'request', format: 'typed', eligibility: 'accepted', text: analysis.source, revisionIntroduced: 1 }],
      onboardingDismissed: true,
      isDemo: false,
    });
    const loaded = loadSavedSession();
    expect(loaded?.version).toBe(1);
    expect(loaded?.sourceText).toBe(analysis.source);
    expect(loaded?.onboardingDismissed).toBe(true);
    expect(loaded?.acceptedSources).toHaveLength(1);
  });

  it('falls back safely on corrupt JSON or wrong schema version and supports clearSavedSession', () => {
    localStorage.setItem(STORAGE_KEY, '{not-valid-json');
    expect(loadSavedSession()).toBeUndefined();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();

    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 999 }));
    expect(loadSavedSession()).toBeUndefined();

    const analysis = analyze('website');
    saveSession({
      version: 1,
      sourceText: 'website',
      options: {},
      baseAnalysis: analysis,
      analysis,
      decisionHistory: [],
      sessionHistory: startHistory(analysis),
      transitionIndex: 0,
      acceptedSources: [],
      onboardingDismissed: false,
      isDemo: false,
    });
    clearSavedSession();
    expect(loadSavedSession()).toBeUndefined();
  });
});
