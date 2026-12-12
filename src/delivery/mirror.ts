import type { Analysis } from '../contract/schemas';
import { node } from '../ui/dom';
import { sanitizeHtmlForSandbox } from './sandbox';
import { validateLiveUrl } from './url-guard';
import {
  buildElementLocator,
  formatChangeRequestsExport,
  verifyDeliveryAgainstBrief,
  type ChangeRequestRecord,
  type DeliveryCheckItem,
  type MappingLedgerEntry,
} from './verifier';
import { parseZipArchive, selectEntryPoint, type ParsedZipArchive } from './zip';

export type PaneSide = 'reference' | 'delivery';
export type SourceMode = 'zip' | 'html' | 'url' | 'screenshot';
export type PrecisionTier = 'Anchored' | 'Approximate';
export type MirrorMode = 'browse' | 'pin' | 'map';

interface PaneState {
  mode: SourceMode;
  tier: PrecisionTier;
  loaded: boolean;
  archive?: ParsedZipArchive;
  doc: Document | null;
}

export interface MirrorControllerHandle {
  setAnalysis: (analysis: Analysis | undefined) => void;
  dispose: () => void;
}

export function mountMirrorView(
  _desk: HTMLElement,
  signal: AbortSignal,
  getAnalysis: () => Analysis | undefined,
): MirrorControllerHandle {
  const query = <T extends HTMLElement = HTMLElement>(id: string) =>
    document.getElementById(id) as T;

  let activeMode: MirrorMode = 'browse';
  let syncScroll = true;
  let pendingMapSource: { locator: string; text: string } | null = null;
  let pendingPin: { pane: PaneSide; tier: PrecisionTier; locator: string } | null = null;
  let lastProgrammaticSyncAt = 0;
  let manualOverrideUntil = 0;

  const changeRequests: ChangeRequestRecord[] = [];
  const ledger: MappingLedgerEntry[] = [];
  let nextCrId = 0;
  let nextLedgerId = 0;

  const panes: Record<PaneSide, PaneState> = {
    reference: { mode: 'zip', tier: 'Approximate', loaded: false, doc: null },
    delivery: { mode: 'zip', tier: 'Approximate', loaded: false, doc: null },
  };

  const listen = (target: EventTarget, event: string, fn: EventListener) =>
    target.addEventListener(event, fn, { signal });

  function bothAnchored(): boolean {
    return (
      panes.reference.loaded &&
      panes.delivery.loaded &&
      panes.reference.tier === 'Anchored' &&
      panes.delivery.tier === 'Anchored'
    );
  }

  function updateToolbar(): void {
    const anchoredBoth = bothAnchored();
    const mapBtn = query<HTMLButtonElement>('mv-mode-map');
    const syncInput = query<HTMLInputElement>('mv-sync-scroll');
    mapBtn.disabled = !anchoredBoth;
    mapBtn.title = anchoredBoth
      ? 'Link a Reference element to its Delivery counterpart'
      : 'Link mode requires both panes to be Anchored (.zip or .html).';
    if (!anchoredBoth && activeMode === 'map') {
      activeMode = 'browse';
    }
    syncInput.disabled = !anchoredBoth;
    if (!anchoredBoth) {
      syncInput.checked = false;
      syncScroll = false;
    } else if (!syncInput.checked && syncScroll) {
      syncInput.checked = true;
    }

    for (const mode of ['browse', 'pin', 'map'] as const) {
      const btn = query<HTMLButtonElement>(`mv-mode-${mode}`);
      const selected = activeMode === mode;
      btn.setAttribute('aria-pressed', String(selected));
      btn.className = selected ? '' : 'secondary-button';
    }

    for (const side of ['reference', 'delivery'] as const) {
      const overlay = query(`mv-${side}-overlay`);
      const showOverlay = activeMode === 'pin' || (activeMode === 'map' && anchoredBoth);
      overlay.hidden = !showOverlay;
      overlay.dataset.mode = activeMode;
      overlay.textContent =
        activeMode === 'pin'
          ? `Comment mode (${panes[side].tier}) — click to ask for changes`
          : activeMode === 'map'
            ? side === 'reference'
              ? 'Link mode — click Reference element'
              : pendingMapSource
                ? 'Link mode — click Delivery counterpart'
                : 'Link mode — pick Reference element first'
            : '';
    }

    query('mv-mode-reason').textContent =
      activeMode === 'browse'
        ? anchoredBoth
          ? 'Browse mode active. Link mode and Sync scroll are unlocked.'
          : 'Browse mode active. Load .zip or .html on both panes to unlock Link mode and Sync scroll.'
        : activeMode === 'pin'
          ? 'Comment mode active. Click either pane to attach a verbatim change request (iframe passthrough blocked).'
          : 'Link mode active: click an item on the left (Reference), then click its match on the right (Delivery).';
  }

  function updateTierBadge(side: PaneSide, tier: PrecisionTier): void {
    panes[side].tier = tier;
    const badge = query(`mv-${side}-tier`);
    badge.textContent = tier;
    badge.className = `mv-tier ${tier === 'Anchored' ? 'mv-tier-anchored' : 'mv-tier-approximate'}`;
    badge.title =
      tier === 'Anchored'
        ? 'Anchored — we can check exact page elements'
        : 'Approximate — this site loaded from the web or as an image, so we can only check the general area';
  }

  function renderChecklist(): void {
    const analysis = getAnalysis();
    const result = verifyDeliveryAgainstBrief(analysis, panes.delivery.doc, ledger);
    const reqGate = analysis ? analysis.gate : 'Pending';
    query('dv-readiness-strip').textContent = `Request: ${reqGate} · ${result.summaryText}`;

    const host = query('dv-checklist-panel');
    host.replaceChildren();
    if (!result.items.length) {
      host.append(node('p', 'fd-empty-note', 'Analyse a request to populate delivery checks.'));
      return;
    }

    for (const item of result.items) {
      host.append(renderCheckCard(item));
    }
  }

  function renderCheckCard(item: DeliveryCheckItem): HTMLElement {
    const card = node('article', 'diagnostic dv-check-card');
    const top = node('div', 'diagnostic-top');
    const badgeClass =
      item.status === 'Delivered' ? 'confirmed' : item.status === 'Partial' ? 'unclear' : 'missing';
    const badge = node('span', `diagnostic-badge ${badgeClass}`, `${item.glyph} ${item.status}`);
    top.append(node('h4', '', `${item.label}: ${item.requirementText}`), badge);
    card.append(top, node('p', '', item.reason));
    if (item.locator) {
      const jump = node(
        'button',
        'secondary-button',
        `Jump to ${item.locator.selector} (${item.locator.source})`,
      );
      jump.type = 'button';
      listen(jump, 'click', () => {
        setView('mirror');
        highlightInPane('delivery', item.locator!.selector);
      });
      card.append(jump);
    }
    return card;
  }

  function highlightInPane(side: PaneSide, selector: string): void {
    const doc = panes[side].doc;
    if (!doc) return;
    const target = doc.querySelector(selector);
    if (!target) return;
    target.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const prevOutline = (target as HTMLElement).style.outline;
    (target as HTMLElement).style.outline = '3px solid #452631';
    setTimeout(() => {
      (target as HTMLElement).style.outline = prevOutline;
    }, 1800);
  }

  function setView(view: 'mirror' | 'checklist'): void {
    query('dv-mirror-panel').hidden = view !== 'mirror';
    query('dv-checklist-panel').hidden = view !== 'checklist';
    const mBtn = query<HTMLButtonElement>('dv-view-mirror');
    const cBtn = query<HTMLButtonElement>('dv-view-checklist');
    mBtn.setAttribute('aria-pressed', String(view === 'mirror'));
    cBtn.setAttribute('aria-pressed', String(view === 'checklist'));
    mBtn.className = view === 'mirror' ? '' : 'secondary-button';
    cBtn.className = view === 'checklist' ? '' : 'secondary-button';
  }

  function attachAnchoredScroll(side: PaneSide): void {
    const frame = query<HTMLIFrameElement>(`mv-${side}-frame`);
    const win = frame.contentWindow;
    if (!win) return;
    win.addEventListener(
      'scroll',
      () => {
        const now = performance.now();
        // If user manually scrolls target while programmatic sync recently fired, user wins (INV-21).
        if (now - lastProgrammaticSyncAt < 80) return;
        if (!syncScroll || !bothAnchored() || now < manualOverrideUntil) return;
        const other: PaneSide = side === 'reference' ? 'delivery' : 'reference';
        const otherFrame = query<HTMLIFrameElement>(`mv-${other}-frame`);
        const otherWin = otherFrame.contentWindow;
        const otherDoc = panes[other].doc;
        const thisDoc = panes[side].doc;
        if (!otherWin || !otherDoc || !thisDoc) return;

        const maxSrc = Math.max(1, thisDoc.documentElement.scrollHeight - win.innerHeight);
        const ratio = Math.min(1, Math.max(0, win.scrollY / maxSrc));
        const maxDst = Math.max(1, otherDoc.documentElement.scrollHeight - otherWin.innerHeight);
        lastProgrammaticSyncAt = performance.now();
        otherWin.scrollTo({ top: ratio * maxDst, behavior: 'instant' });
      },
      { signal },
    );
  }

  function renderAnchoredHtml(
    side: PaneSide,
    rawHtml: string,
    entryPath: string,
    entries?: ReadonlyMap<string, Uint8Array>,
  ): void {
    const sanitized = sanitizeHtmlForSandbox(rawHtml, entryPath, entries);
    const frame = query<HTMLIFrameElement>(`mv-${side}-frame`);
    frame.setAttribute('sandbox', 'allow-same-origin');
    frame.removeAttribute('src');
    frame.srcdoc = sanitized.html;
    frame.onload = () => {
      panes[side].doc = frame.contentDocument;
      panes[side].loaded = true;
      updateTierBadge(side, 'Anchored');
      if (bothAnchored()) {
        syncScroll = true;
        query<HTMLInputElement>('mv-sync-scroll').checked = true;
      }
      attachAnchoredScroll(side);
      updateToolbar();
      renderChecklist();
    };
    const blockedNote = sanitized.blockedExternalRefs.length
      ? ` · ${sanitized.blockedExternalRefs.length} external reference(s) blocked`
      : '';
    query(`mv-${side}-status`).textContent =
      `Anchored · rendered ${entryPath} locally (${sanitized.strippedScripts} script/handler(s) stripped${blockedNote}).`;
  }

  function renderEntryChooser(side: PaneSide, archive: ParsedZipArchive, candidates: string[], reason: string): void {
    const chooser = query(`mv-${side}-entry-chooser`);
    chooser.replaceChildren(node('p', 'unresolved-value', reason));
    const group = node('div', 'fd-actions');
    for (const candidate of candidates) {
      const btn = node('button', 'secondary-button', candidate);
      btn.type = 'button';
      listen(btn, 'click', () => {
        const bytes = archive.entries.get(candidate);
        if (!bytes) return;
        const html = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
        chooser.hidden = true;
        renderAnchoredHtml(side, html, candidate, archive.entries);
      });
      group.append(btn);
    }
    chooser.append(group);
    chooser.hidden = false;
  }

  async function handleFileUpload(side: PaneSide, file: File): Promise<void> {
    const mode = panes[side].mode;
    const chooser = query(`mv-${side}-entry-chooser`);
    chooser.hidden = true;
    chooser.replaceChildren();

    if (mode === 'screenshot') return; // handled by existing screenshot listeners
    const nameLower = file.name.toLowerCase();
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      if (mode === 'zip' || nameLower.endsWith('.zip')) {
        const archive = await parseZipArchive(buf);
        panes[side].archive = archive;
        const selection = selectEntryPoint(archive.paths);
        if (selection.kind === 'none') {
          query(`mv-${side}-status`).textContent = selection.reason;
          return;
        }
        if (selection.kind === 'ambiguous') {
          query(`mv-${side}-status`).textContent = 'Entry-point choice needed before rendering.';
          renderEntryChooser(side, archive, selection.candidates, selection.reason);
          return;
        }
        const entryBytes = archive.entries.get(selection.path)!;
        const html = new TextDecoder('utf-8', { fatal: false }).decode(entryBytes);
        renderAnchoredHtml(side, html, selection.path, archive.entries);
      } else if (nameLower.endsWith('.html') || nameLower.endsWith('.htm')) {
        const html = new TextDecoder('utf-8', { fatal: false }).decode(buf);
        renderAnchoredHtml(side, html, file.name);
      } else {
        query(`mv-${side}-status`).textContent = 'Choose a .zip archive or .html file for this mode.';
      }
    } catch (err) {
      panes[side].loaded = false;
      panes[side].doc = null;
      query(`mv-${side}-status`).textContent =
        err instanceof Error ? err.message : 'Archive could not be loaded.';
      updateToolbar();
      renderChecklist();
    }
  }

  function renderChangeRequests(): void {
    const host = query('mv-change-requests');
    host.replaceChildren();
    query('mv-cr-count').textContent = String(changeRequests.length);
    const hasItems = changeRequests.length > 0;
    query<HTMLButtonElement>('mv-cr-export-chat').disabled = !hasItems;
    query<HTMLButtonElement>('mv-cr-export-md').disabled = !hasItems;
    query<HTMLButtonElement>('mv-cr-export-txt').disabled = !hasItems;

    if (!hasItems) {
      host.append(
        node(
          'p',
          'fd-empty-note',
          'No change requests yet. Switch to Ask for changes mode and click any element or coordinate.',
        ),
      );
      return;
    }

    for (const cr of changeRequests) {
      const card = node('article', 'fd-mapping-record');
      card.append(
        node('span', 'fd-status-tag', `${cr.pane.toUpperCase()} · ${cr.tier}`),
        node('p', 'fd-caption', `Locator: ${cr.locator}`),
        node('pre', 'fd-example-source', cr.text),
      );
      host.append(card);
    }
  }

  function renderMappingLedger(): void {
    const host = query('mv-mapping-ledger');
    host.replaceChildren();
    query('mv-ledger-count').textContent = String(ledger.length);
    if (!ledger.length) {
      host.append(
        node(
          'p',
          'fd-empty-note',
          'No linked items yet. Load Anchored panes on both sides and use Link mode to connect matching parts.',
        ),
      );
      return;
    }
    for (const entry of ledger) {
      const card = node('article', 'fd-mapping-record');
      card.append(
        node('span', 'fd-status-tag', 'HUMAN-AUTHORED LEDGER FACT'),
        node('p', '', `Reference: ${entry.referenceLocator} (“${entry.referenceText}”)`),
        node('p', '', `Delivery: ${entry.deliveryLocator} (“${entry.deliveryText}”)`),
        node('p', 'fd-caption', `Recorded ${entry.createdAt}`),
      );
      host.append(card);
    }
  }

  function resolveOverlayHit(side: PaneSide, clientX: number, clientY: number): { locator: string; text: string } {
    const overlay = query(`mv-${side}-overlay`);
    const rect = overlay.getBoundingClientRect();
    const xPct = Math.round(((clientX - rect.left) / Math.max(1, rect.width)) * 1000) / 10;
    const yPct = Math.round(((clientY - rect.top) / Math.max(1, rect.height)) * 1000) / 10;

    if (panes[side].tier === 'Anchored' && panes[side].doc) {
      const doc = panes[side].doc!;
      const el = doc.elementFromPoint(clientX - rect.left, clientY - rect.top);
      if (el) {
        return {
          locator: buildElementLocator(el),
          text: (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 80),
        };
      }
    }
    return { locator: `approx(${xPct}%, ${yPct}%)`, text: '' };
  }

  // Wire view & mode buttons
  listen(query('dv-view-mirror'), 'click', () => setView('mirror'));
  listen(query('dv-view-checklist'), 'click', () => setView('checklist'));
  for (const mode of ['browse', 'pin', 'map'] as const) {
    listen(query(`mv-mode-${mode}`), 'click', () => {
      if (mode === 'map' && !bothAnchored()) return;
      activeMode = mode;
      pendingMapSource = null;
      updateToolbar();
    });
  }
  listen(query('mv-sync-scroll'), 'change', () => {
    syncScroll = query<HTMLInputElement>('mv-sync-scroll').checked;
    if (!syncScroll) manualOverrideUntil = performance.now() + 250;
  });

  // Wire Pin composer & verbatim exports (INV-22)
  listen(query('mv-pin-save'), 'click', () => {
    if (!pendingPin) return;
    const text = query<HTMLTextAreaElement>('mv-pin-text').value;
    if (!text) return;
    changeRequests.push({
      id: `cr-${++nextCrId}`,
      pane: pendingPin.pane,
      tier: pendingPin.tier,
      locator: pendingPin.locator,
      text, // byte-verbatim, never trimmed or paraphrased (INV-22)
      createdAt: new Date().toISOString(),
    });
    pendingPin = null;
    query('mv-pin-composer').hidden = true;
    query<HTMLTextAreaElement>('mv-pin-text').value = '';
    renderChangeRequests();
  });
  listen(query('mv-pin-cancel'), 'click', () => {
    pendingPin = null;
    query('mv-pin-composer').hidden = true;
  });
  for (const fmt of ['chat', 'md', 'txt'] as const) {
    listen(query(`mv-cr-export-${fmt}`), 'click', () => {
      const mappedFmt = fmt === 'md' ? 'markdown' : fmt === 'txt' ? 'text' : 'chat';
      const out = formatChangeRequestsExport(changeRequests, mappedFmt);
      const preview = query('mv-cr-export-preview');
      preview.hidden = false;
      preview.textContent = out;
    });
  }

  // Wire per-pane controls
  for (const side of ['reference', 'delivery'] as const) {
    const modeSelect = query<HTMLSelectElement>(`mv-${side}-mode`);
    const fileInput = query<HTMLInputElement>(`mv-${side}-file`);
    const urlBox = query(`mv-${side}-url-box`);
    const viewport = query(`mv-${side}-viewport`);
    const shotWrap = query(`mv-${side}-shot-wrap`);

    listen(modeSelect, 'change', () => {
      const mode = modeSelect.value as SourceMode;
      panes[side].mode = mode;
      urlBox.hidden = mode !== 'url';
      viewport.hidden = mode === 'screenshot';
      shotWrap.hidden = mode !== 'screenshot';
      query(`mv-${side}-file-label`).hidden = mode === 'url';
      if (mode === 'url' || mode === 'screenshot') {
        panes[side].doc = null;
        updateTierBadge(side, 'Approximate');
      }
      updateToolbar();
      renderChecklist();
    });

    listen(fileInput, 'change', () => {
      const file = fileInput.files?.[0];
      if (file) void handleFileUpload(side, file);
    });

    listen(query(`mv-${side}-url-load`), 'click', () => {
      const ack = query<HTMLInputElement>(`mv-${side}-url-ack`);
      const rawUrl = query<HTMLInputElement>(`mv-${side}-url`).value;
      if (!ack.checked) {
        query(`mv-${side}-status`).textContent =
          'Confirm the external-address consent checkbox before loading a live URL.';
        return;
      }
      const check = validateLiveUrl(rawUrl);
      if (!check.ok) {
        query(`mv-${side}-status`).textContent = check.reason;
        return;
      }
      const frame = query<HTMLIFrameElement>(`mv-${side}-frame`);
      frame.removeAttribute('srcdoc');
      frame.setAttribute('sandbox', 'allow-scripts');
      frame.src = check.url;
      panes[side].doc = null;
      panes[side].loaded = true;
      updateTierBadge(side, 'Approximate');
      query(`mv-${side}-status`).textContent = `Approximate · external URL loaded (${check.hostname}).`;
      updateToolbar();
      renderChecklist();
    });

    listen(query(`mv-${side}-overlay`), 'click', event => {
      const e = event as MouseEvent;
      if (activeMode === 'pin') {
        const hit = resolveOverlayHit(side, e.clientX, e.clientY);
        pendingPin = { pane: side, tier: panes[side].tier, locator: hit.locator };
        query('mv-pin-target-info').textContent =
          `Target: ${side} (${panes[side].tier}) · ${hit.locator}`;
        query('mv-pin-composer').hidden = false;
        query<HTMLTextAreaElement>('mv-pin-text').focus();
      } else if (activeMode === 'map' && bothAnchored()) {
        const hit = resolveOverlayHit(side, e.clientX, e.clientY);
        if (side === 'reference') {
          pendingMapSource = hit;
          updateToolbar();
        } else if (side === 'delivery' && pendingMapSource) {
          ledger.push({
            id: `map-${++nextLedgerId}`,
            referenceLocator: pendingMapSource.locator,
            referenceText: pendingMapSource.text || pendingMapSource.locator,
            deliveryLocator: hit.locator,
            deliveryText: hit.text || hit.locator,
            createdAt: new Date().toISOString(),
            author: 'human',
          });
          pendingMapSource = null;
          updateToolbar();
          renderMappingLedger();
          renderChecklist();
        }
      }
    });
  }

  updateToolbar();
  renderChangeRequests();
  renderMappingLedger();
  renderChecklist();

  return {
    setAnalysis: () => renderChecklist(),
    dispose: () => {
      panes.reference.doc = null;
      panes.delivery.doc = null;
      delete panes.reference.archive;
      delete panes.delivery.archive;
    },
  };
}
