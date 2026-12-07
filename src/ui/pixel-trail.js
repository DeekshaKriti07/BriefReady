/** Vanilla JS, additive canvas overlay. Never changes the native cursor. */

/** Visit every grid cell touched by a segment (supercover, including corner neighbours). */
export function traceGridSegment(x0, y0, x1, y1, cell, visit) {
  if (!(cell > 0) || ![x0, y0, x1, y1, cell].every(Number.isFinite)) return;
  let col = Math.floor(x0 / cell), row = Math.floor(y0 / cell);
  const endCol = Math.floor(x1 / cell), endRow = Math.floor(y1 / cell);
  const dx = x1 - x0, dy = y1 - y0;
  const sx = Math.sign(dx), sy = Math.sign(dy);
  const tx = dx ? cell / Math.abs(dx) : Infinity;
  const ty = dy ? cell / Math.abs(dy) : Infinity;
  let nextX = dx ? ((sx > 0 ? col + 1 : col) * cell - x0) / dx : Infinity;
  let nextY = dy ? ((sy > 0 ? row + 1 : row) * cell - y0) / dy : Infinity;
  visit(col, row);
  const limit = Math.abs(endCol - col) + Math.abs(endRow - row) + 1;
  for (let i = 0; i < limit && (col !== endCol || row !== endRow); i++) {
    if (Math.abs(nextX - nextY) < 1e-10) {
      visit(col + sx, row);
      visit(col, row + sy);
      col += sx; row += sy; nextX += tx; nextY += ty;
    } else if (nextX < nextY) {
      col += sx; nextX += tx;
    } else {
      row += sy; nextY += ty;
    }
    visit(col, row);
  }
}

/** Clip before interpolation: off-surface coordinates cannot create an enormous path. */
export function clipSegment(x0, y0, x1, y1, width, height) {
  if (width <= 0 || height <= 0) return null;
  const dx = x1 - x0, dy = y1 - y0;
  let enter = 0, exit = 1;
  for (const [p, q] of [[-dx, x0], [dx, width - x0], [-dy, y0], [dy, height - y0]]) {
    if (p === 0) { if (q < 0) return null; continue; }
    const t = q / p;
    if (p < 0) enter = Math.max(enter, t); else exit = Math.min(exit, t);
    if (enter > exit) return null;
  }
  const edge = (n, max) => Math.max(0, Math.min(max - 0.000001, n));
  return [edge(x0 + enter * dx, width), edge(y0 + enter * dy, height), edge(x0 + exit * dx, width), edge(y0 + exit * dy, height)];
}

/**
 * @param {{container?: HTMLElement, cell?: number, gap?: number, decay?: number}} [options]
 * @returns {() => void} Idempotent teardown, including media/resize/pointer listeners.
 */
export function mountPixelTrail({container = document.documentElement, cell = 20, gap = 2, decay = 0.94} = {}) {
  if (!(cell > 0 && Number.isFinite(cell)) || !(gap >= 0 && gap < cell) || !(decay > 0 && decay < 1)) {
    throw new RangeError('Pixel Trail requires cell > 0, 0 ≤ gap < cell, and 0 < decay < 1.');
  }
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let disposed = false, stopActive;

  function activate() {
    const layer = document.createElement('div');
    layer.className = 'pixel-trail';
    layer.setAttribute('aria-hidden', 'true');
    const canvas = document.createElement('canvas');
    canvas.className = 'pixel-trail__canvas';
    canvas.setAttribute('aria-hidden', 'true');
    layer.append(canvas);
    const ctx = canvas.getContext('2d', {alpha: true});
    if (!ctx) return () => {};
    document.body.append(layer);

    const fullscreen = container === document.documentElement || container === document.body;
    const heat = new Map();
    let points = [], previous = null, raf = 0, dirty = true, stopped = false;
    let bounds = {left: 0, top: 0, width: 0, height: 0}, ratio = 0;
    let dprMedia;
    const request = () => { if (!raf && !stopped && !document.hidden) raf = window.requestAnimationFrame(frame); };
    const invalidate = () => { dirty = true; request(); };
    const resetPath = () => { points = []; previous = null; };
    const leave = () => { resetPath(); };
    const pointerOut = event => { if (!event.relatedTarget) leave(); };
    const visibility = () => {
      resetPath(); heat.clear(); ctx.clearRect(0, 0, bounds.width, bounds.height);
      if (raf) window.cancelAnimationFrame(raf);
      raf = 0;
      if (!document.hidden) invalidate();
    };
    const pointerMove = event => {
      if (event.pointerType === 'touch' || document.hidden) return;
      // “Interactive” has this exact definition; no roles, summary or div heuristics.
      const interactive = event.target instanceof Element && Boolean(event.target.closest('a, button, input'));
      const samples = event.getCoalescedEvents?.() || [];
      for (const sample of [...samples, event]) {
        if (Number.isFinite(sample.clientX) && Number.isFinite(sample.clientY)) {
          const point = {x: sample.clientX, y: sample.clientY, interactive};
          if (points.length < 4096) points.push(point); else points[points.length - 1] = point;
        }
      }
      dirty = true; request();
    };
    const watchDpr = () => {
      dprMedia?.removeEventListener('change', onDpr);
      dprMedia = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
      dprMedia.addEventListener('change', onDpr);
    };
    const onDpr = () => { watchDpr(); invalidate(); };
    function measure() {
      dirty = false;
      const next = fullscreen ? {left: 0, top: 0, width: window.innerWidth, height: window.innerHeight} : container.getBoundingClientRect();
      const rawDpr = window.devicePixelRatio;
      const dpr = Number.isFinite(rawDpr) && rawDpr > 0 ? Math.min(2, rawDpr) : 1;
      const resized = next.width !== bounds.width || next.height !== bounds.height || dpr !== ratio;
      const moved = next.left !== bounds.left || next.top !== bounds.top;
      if (moved || resized) previous = null;
      bounds = {left: next.left, top: next.top, width: Math.max(0, next.width), height: Math.max(0, next.height)};
      layer.style.left = `${bounds.left}px`;
      layer.style.top = `${bounds.top}px`;
      layer.style.width = `${bounds.width}px`;
      layer.style.height = `${bounds.height}px`;
      if (resized) {
        ratio = dpr;
        canvas.width = Math.ceil(bounds.width * ratio);
        canvas.height = Math.ceil(bounds.height * ratio);
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        heat.clear();
      }
    }
    function ignite(col, row, interactive) {
      if (col < 0 || row < 0 || col * cell >= bounds.width || row * cell >= bounds.height) return;
      heat.set(`${col},${row}`, {col, row, value: 1, interactive});
    }
    function frame() {
      raf = 0;
      if (stopped || document.hidden) return;
      if (dirty) measure();
      const batch = points; points = [];
      for (const point of batch) {
        const end = {x: point.x - bounds.left, y: point.y - bounds.top};
        const start = previous || end;
        const segment = clipSegment(start.x, start.y, end.x, end.y, bounds.width, bounds.height);
        if (segment) traceGridSegment(...segment, cell, (col, row) => ignite(col, row, point.interactive));
        previous = end;
      }
      ctx.clearRect(0, 0, bounds.width, bounds.height);
      for (const [key, pixel] of heat) {
        const x = pixel.col * cell + gap / 2, y = pixel.row * cell + gap / 2;
        const size = cell - gap;
        // CSS 90deg: left white → right blue. Colours are unchanged in the warm site theme.
        const gradient = ctx.createLinearGradient(x, y, x + size, y);
        gradient.addColorStop(0, '#FFFFFF'); gradient.addColorStop(1, '#5B9BF6');
        ctx.globalAlpha = pixel.value;
        ctx.fillStyle = gradient;
        ctx.fillRect(x, y, size, size);
        if (pixel.interactive) {
          ctx.strokeStyle = '#5B9BF6'; ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, Math.max(0, size - 1), Math.max(0, size - 1));
        }
        pixel.value *= decay;
        if (pixel.value < 0.015) heat.delete(key);
      }
      ctx.globalAlpha = 1;
      // One shared rAF for input, measurement, interpolation, drawing and decay. Sleep when cold.
      if (heat.size || points.length || dirty) request();
    }
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(invalidate) : null;
    observer?.observe(container);
    window.addEventListener('pointermove', pointerMove, {passive: true});
    window.addEventListener('pointerout', pointerOut, {passive: true});
    window.addEventListener('blur', leave);
    window.addEventListener('resize', invalidate, {passive: true});
    window.addEventListener('scroll', invalidate, {passive: true, capture: true});
    document.addEventListener('visibilitychange', visibility);
    watchDpr(); request();
    return () => {
      if (stopped) return;
      stopped = true;
      if (raf) window.cancelAnimationFrame(raf);
      observer?.disconnect();
      dprMedia?.removeEventListener('change', onDpr);
      window.removeEventListener('pointermove', pointerMove);
      window.removeEventListener('pointerout', pointerOut);
      window.removeEventListener('blur', leave);
      window.removeEventListener('resize', invalidate);
      window.removeEventListener('scroll', invalidate, true);
      document.removeEventListener('visibilitychange', visibility);
      resetPath(); heat.clear(); layer.remove();
    };
  }
  function reconcile() {
    const allowed = !disposed && fine.matches && !reduced.matches;
    if (allowed && !stopActive) stopActive = activate();
    else if (!allowed && stopActive) { stopActive(); stopActive = undefined; }
  }
  fine.addEventListener('change', reconcile);
  reduced.addEventListener('change', reconcile);
  reconcile();
  return () => {
    if (disposed) return;
    disposed = true;
    fine.removeEventListener('change', reconcile);
    reduced.removeEventListener('change', reconcile);
    stopActive?.(); stopActive = undefined;
  };
}
