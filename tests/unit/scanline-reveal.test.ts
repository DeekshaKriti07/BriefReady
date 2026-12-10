import { describe, expect, it, vi } from 'vitest';
import { emitLineProgressFromText } from '../../src/extract/progress';
import { getActiveScanlineRafCount, mountScanlineReveal } from '../../src/ui/scanline-reveal';

function installMinimalDom(hidden = false) {
  const listeners = new Map<string, Set<() => void>>();
  let nextRaf = 1;
  const rafQueue = new Map<number, () => void>();

  const makeEl = (tag: string) => {
    const el: Record<string, unknown> = {
      tagName: tag.toUpperCase(),
      className: '',
      textContent: '',
      value: 0,
      max: 100,
      hidden: false,
      width: 0,
      height: 0,
      style: {},
      children: [] as unknown[],
      attributes: new Map<string, string>(),
      setAttribute(k: string, v: string) {
        (this.attributes as Map<string, string>).set(k, v);
      },
      append(...nodes: unknown[]) {
        (this.children as unknown[]).push(...nodes);
      },
      replaceChildren(...nodes: unknown[]) {
        this.children = [...nodes];
      },
      getContext() {
        return {
          save() {},
          restore() {},
          scale() {},
          clearRect() {},
          fillRect() {},
          fillStyle: '',
          shadowColor: '',
          shadowBlur: 0,
        };
      },
    };
    return el;
  };

  vi.stubGlobal('window', { devicePixelRatio: 1 });
  vi.stubGlobal('document', {
    hidden,
    createElement: (tag: string) => makeEl(tag),
    addEventListener: (ev: string, fn: () => void) => {
      if (!listeners.has(ev)) listeners.set(ev, new Set());
      listeners.get(ev)!.add(fn);
    },
    removeEventListener: (ev: string, fn: () => void) => {
      listeners.get(ev)?.delete(fn);
    },
  });
  vi.stubGlobal('requestAnimationFrame', (cb: () => void) => {
    const id = nextRaf++;
    rafQueue.set(id, cb);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => {
    rafQueue.delete(id);
  });

  return {
    host: makeEl('div') as unknown as HTMLElement,
    flushRafFrame() {
      const first = rafQueue.entries().next();
      if (!first.done) {
        const [id, cb] = first.value;
        rafQueue.delete(id);
        cb();
      }
    },
    setHidden(value: boolean) {
      (globalThis.document as unknown as { hidden: boolean }).hidden = value;
      for (const fn of listeners.get('visibilitychange') ?? []) fn();
    },
  };
}

describe('Scanline Reveal — INV-9..INV-14', () => {
  it('INV-9 & INV-10: driven only by real progress events and freezes on worker failure', () => {
    const dom = installMinimalDom();
    const ctrl = mountScanlineReveal(dom.host, 'brief.pdf', { reducedMotion: () => false });

    ctrl.pushProgress({
      stage: 'extracting',
      pageIndex: 2,
      totalPages: 5,
      lineIndex: 1,
      totalLines: 1,
      revealedText: 'Page 1\nPage 2',
      offsetStart: 0,
      offsetEnd: 13,
      timestamp: 10,
    });
    dom.flushRafFrame();
    ctrl.fail('Worker terminated mid-scan.');

    const tel = ctrl.getTelemetry();
    expect(tel.frozen).toBe(true);
    expect(tel.reportedProgress).toBeCloseTo(0.4, 2);
    expect(tel.smoothedProgress).toBeLessThanOrEqual(tel.reportedProgress);
    expect(tel.activeRafCount).toBe(0);
    ctrl.dispose();
  });

  it('INV-11: reduced-motion mode draws zero canvas frames', () => {
    const dom = installMinimalDom();
    const ctrl = mountScanlineReveal(dom.host, 'brief.txt', { reducedMotion: () => true });
    emitLineProgressFromText('Line one\nLine two', e => ctrl.pushProgress(e), 1, 1);
    expect(ctrl.getTelemetry().canvasFramesDrawn).toBe(0);
    expect(ctrl.getTelemetry().revealedText).toBe('Line one\nLine two');
    ctrl.dispose();
  });

  it('INV-12 & INV-13: pauses on background tab and leaves zero orphaned rAF loops after 10 rapid imports', () => {
    const dom = installMinimalDom();
    for (let i = 0; i < 10; i++) {
      const ctrl = mountScanlineReveal(dom.host, `doc-${i}.txt`, { reducedMotion: () => false });
      ctrl.pushProgress({
        stage: 'extracting',
        pageIndex: 1,
        totalPages: 2,
        lineIndex: 1,
        totalLines: 2,
        revealedText: 'Hello',
        offsetStart: 0,
        offsetEnd: 5,
        timestamp: i,
      });
      dom.setHidden(true);
      expect(getActiveScanlineRafCount()).toBe(0);
      ctrl.dispose();
    }
    expect(getActiveScanlineRafCount()).toBe(0);
  });

  it('INV-14: revealed text is byte-identical to engine output', () => {
    const dom = installMinimalDom();
    const ctrl = mountScanlineReveal(dom.host, 'notes.md', { reducedMotion: () => false });
    const exact = 'Budget: ₹25,000\nDeadline: 2026-12-25\n“Quote”';
    ctrl.pushProgress({
      stage: 'complete',
      pageIndex: 1,
      totalPages: 1,
      lineIndex: 3,
      totalLines: 3,
      revealedText: exact,
      offsetStart: 0,
      offsetEnd: exact.length,
      timestamp: 42,
    });
    expect(ctrl.getTelemetry().revealedText).toBe(exact);
    ctrl.dispose();
  });
});
