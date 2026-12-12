import type { ExtractionProgressEvent } from '../extract/progress';
import { node } from './dom';

export interface ScanlineRevealController {
  pushProgress: (event: ExtractionProgressEvent) => void;
  fail: (message: string) => void;
  dispose: () => void;
  getTelemetry: () => {
    canvasFramesDrawn: number;
    activeRafCount: number;
    smoothedProgress: number;
    reportedProgress: number;
    frozen: boolean;
    revealedText: string;
  };
}

let globalActiveRafLoops = 0;
export function getActiveScanlineRafCount(): number {
  return globalActiveRafLoops;
}

/**
 * Document import progress display (INV-9..INV-14).
 * Driven exclusively by real ExtractionProgressEvents; never runs a timer to 100%.
 * Under prefers-reduced-motion: reduce, draws 0 canvas frames and uses a static <progress>.
 */
export function mountScanlineReveal(
  host: HTMLElement,
  filename: string,
  options: { reducedMotion?: () => boolean } = {},
): ScanlineRevealController {
  host.replaceChildren();
  const isReduced = options.reducedMotion ?? (() => matchMedia('(prefers-reduced-motion: reduce)').matches);

  const wrapper = node('section', 'scanline-reveal');
  wrapper.setAttribute('aria-label', `Import progress for ${filename}`);

  const header = node('div', 'scanline-header');
  const title = node('strong', '', `Reading ${filename}…`);
  const readout = node('span', 'scanline-readout', 'Page 0 of 1 · 0%');
  readout.setAttribute('role', 'status');
  readout.setAttribute('aria-live', 'polite');
  header.append(title, readout);

  const staticProgress = document.createElement('progress');
  staticProgress.className = 'scanline-static-progress';
  staticProgress.max = 100;
  staticProgress.value = 0;

  const split = node('div', 'scanline-split');
  const canvas = document.createElement('canvas');
  canvas.className = 'scanline-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const textPane = node('pre', 'scanline-text-reveal', '');
  textPane.setAttribute('aria-label', 'Revealed extracted text');
  split.append(canvas, textPane);

  const errorBanner = node('p', 'unresolved-value', '');
  errorBanner.hidden = true;
  errorBanner.setAttribute('role', 'alert');

  wrapper.append(header, staticProgress, split, errorBanner);
  host.append(wrapper);

  let disposed = false;
  let frozen = false;
  let reportedProgress = 0;
  let smoothedProgress = 0;
  let revealedText = '';
  let canvasFramesDrawn = 0;
  let rafId: number | null = null;
  let lastEvent: ExtractionProgressEvent | null = null;

  const stopRaf = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
      globalActiveRafLoops = Math.max(0, globalActiveRafLoops - 1);
    }
  };

  const drawCanvas = (ratio: number) => {
    if (isReduced()) return;
    const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 2));
    const width = 260;
    const height = 160;
    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    // Desaturated document silhouette (INV-14: abstract ruled lines, never fake text).
    ctx.fillStyle = '#f7f0eb';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = 'rgba(59, 53, 75, 0.14)';
    const lineWidths = [0.62, 0.88, 0.75, 0.9, 0.54, 0.82, 0.7, 0.86, 0.45];
    for (let i = 0; i < lineWidths.length; i++) {
      ctx.fillRect(16, 18 + i * 14, (width - 32) * lineWidths[i]!, 5);
    }

    // Scan head: 2px core line + soft outer glow using --wine / --pink palette.
    const y = Math.max(2, Math.min(height - 2, ratio * height));
    ctx.shadowColor = '#d9b2bb';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#452631';
    ctx.fillRect(0, y - 1, width, 2);
    ctx.restore();
    canvasFramesDrawn++;
  };

  const renderModeVisibility = () => {
    const reduced = isReduced();
    canvas.hidden = reduced;
    staticProgress.hidden = !reduced;
    if (reduced) stopRaf();
  };

  const tick = () => {
    rafId = null;
    globalActiveRafLoops = Math.max(0, globalActiveRafLoops - 1);
    if (disposed || frozen || isReduced() || document.hidden) return;

    // Lerp strictly toward reportedProgress, never exceeding it (INV-9).
    const diff = reportedProgress - smoothedProgress;
    if (Math.abs(diff) < 0.005) {
      smoothedProgress = reportedProgress;
    } else {
      smoothedProgress = Math.min(reportedProgress, smoothedProgress + diff * 0.25);
    }
    drawCanvas(smoothedProgress);

    if (smoothedProgress < reportedProgress) {
      scheduleTick();
    }
  };

  const scheduleTick = () => {
    if (disposed || frozen || isReduced() || document.hidden || rafId !== null) return;
    globalActiveRafLoops++;
    rafId = requestAnimationFrame(tick);
  };

  const onVisibilityChange = () => {
    if (document.hidden) {
      stopRaf();
    } else if (!frozen && !disposed && smoothedProgress < reportedProgress) {
      scheduleTick();
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  renderModeVisibility();

  return {
    pushProgress(event: ExtractionProgressEvent): void {
      if (disposed || frozen) return;
      lastEvent = event;
      renderModeVisibility();

      if (event.stage === 'error') {
        this.fail(event.errorMessage ?? 'Extraction failed.');
        return;
      }

      const pageRatio =
        event.stage === 'complete'
          ? 1
          : Math.min(
              1,
              Math.max(
                0,
                ((event.pageIndex - 1) + event.lineIndex / Math.max(1, event.totalLines)) /
                  Math.max(1, event.totalPages),
              ),
            );
      reportedProgress = Math.max(reportedProgress, pageRatio);
      const pct = Math.round(reportedProgress * 100);

      // Byte-for-byte identical reveal to engine output (INV-14).
      revealedText = event.revealedText;
      textPane.textContent = revealedText;
      staticProgress.value = pct;
      readout.textContent = `Page ${event.pageIndex} of ${event.totalPages} · ${pct}%`;

      if (event.stage === 'complete') {
        reportedProgress = 1;
        smoothedProgress = 1;
        staticProgress.value = 100;
        readout.textContent = `Page ${event.totalPages} of ${event.totalPages} · 100%`;
        stopRaf();
        if (!isReduced()) drawCanvas(1);
        return;
      }

      if (!isReduced()) {
        scheduleTick();
      }
    },

    fail(message: string): void {
      if (disposed) return;
      frozen = true;
      stopRaf();
      const page = lastEvent?.pageIndex ?? 0;
      const total = lastEvent?.totalPages ?? 1;
      const pct = Math.round(reportedProgress * 100);
      readout.textContent = `Stopped at Page ${page} of ${total} · ${pct}%`;
      errorBanner.hidden = false;
      errorBanner.textContent = message;
    },

    dispose(): void {
      if (disposed) return;
      disposed = true;
      stopRaf();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    },

    getTelemetry() {
      return {
        canvasFramesDrawn,
        activeRafCount: globalActiveRafLoops,
        smoothedProgress,
        reportedProgress,
        frozen,
        revealedText,
      };
    },
  };
}
