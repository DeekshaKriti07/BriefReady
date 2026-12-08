import { clearStructuredDraft } from './structured-brief';
import { createEvidenceInbox } from './evidence-inbox';
import { activeDecisionForConflict, applyDecisionHistory, reviewDecision } from '../decisions/review';
import { appendDecision, appendReply, startHistory, type SessionRevision } from '../history/session-history';
import { fieldDiff } from '../patch/diff';
import { EngineClient } from '../worker-bridge/client';
import type { Analysis, AnalyzeOptions, DecisionRecord, ExtractionProvenance, PatchInput, PatchOutput, SourceRecord } from '../contract/schemas';
import { extractFile } from '../extract/extract';
import { createEditor } from './editor';
import { get } from './dom';
import {
  provenanceFromExtraction,
  provenanceOnAcknowledge,
  provenanceOnAnalyze,
  provenanceOnClear,
  provenanceOnManualEdit,
  provenanceOnPatch,
} from './provenance';
import { renderResults, renderPatchSummary, renderScopeChangesPanel } from './results';
import { clearSavedSession, loadSavedSession, saveSession } from './storage';

const GUIDED_DEMO_TEXT =
  'Build a modern website quickly.\n5 pages: home, about, services, contact, blog.\nFeatures: contact form, blog.\nNeed by 20 Dec.\nBudget is 50000 rupees.';

interface Session {
  baseAnalysis: Analysis;
  analysis: Analysis;
  options: AnalyzeOptions;
  readIds: string[];
  revision: number;
  provenance?: ExtractionProvenance;
}

export function startApp(shell: string): void {
  const parsed = new DOMParser().parseFromString(shell, 'text/html');
  get('#app').replaceChildren(...parsed.body.childNodes);
  let engine: EngineClient | undefined;
  let session: Session | undefined;
  let currentProvenance: ExtractionProvenance | undefined;
  let sessionHistory: SessionRevision[] = [];
  let transitionIndex = 0;
  let decisionHistory: DecisionRecord[] = [];
  let acceptedSources: SourceRecord[] = [];
  let onboardingDismissed = false;
  let isDemo = false;
  let busy = false;
  let revision = 0;
  let internalEdit = false;

  const button = get<HTMLButtonElement>('#analyze');
  const loadFileButton = get<HTMLButtonElement>('#load-file');
  const fileInput = get<HTMLInputElement>('#request-file');
  const apply = get<HTMLButtonElement>('#apply-reply');
  const reply = get<HTMLTextAreaElement>('#client-reply');
  const replyClient = get<HTMLInputElement>('#reply-client');
  const replyOwner = get<HTMLInputElement>('#reply-owner');
  const projectType = get<HTMLSelectElement>('#project-type');
  const demoBanner = get<HTMLElement>('#demo-banner');
  const onboardingBanner = get<HTMLElement>('#onboarding-banner');
  const reopenOnboarding = get<HTMLButtonElement>('#reopen-onboarding');
  const workerLoading = get<HTMLElement>('#worker-loading');
  const retryWorker = get<HTMLButtonElement>('#retry-worker');

  const syncOnboarding = () => {
    onboardingBanner.hidden = onboardingDismissed;
    reopenOnboarding.hidden = !onboardingDismissed;
  };

  const persist = () => {
    saveSession({
      version: 1,
      sourceText: editor.text(),
      options: optionsFromUI(),
      ...(session && fresh() ? { baseAnalysis: session.baseAnalysis, analysis: session.analysis } : {}),
      decisionHistory,
      sessionHistory,
      transitionIndex,
      acceptedSources,
      onboardingDismissed,
      isDemo,
    });
  };

  const fresh = () => Boolean(session && session.revision === revision);

  const refreshReply = () => {
    const total = (session?.analysis.source.length ?? 0) + 1 + reply.value.length;
    get('#reply-counter').textContent = `${reply.value.length.toLocaleString('en-US')} reply characters · ${total.toLocaleString('en-US')} / 50,000 combined`;
    apply.disabled = busy || !fresh() || !reply.value.trim() || !replyClient.checked || total > 50000;
    get('#reply-hint').textContent = !fresh()
      ? 'The request changed. Clarify again before applying a reply.'
      : total > 50000
        ? 'Combined text exceeds 50,000 characters.'
        : !replyClient.checked
          ? 'Declare that this reply was written by the client.'
          : !reply.value.trim()
            ? 'Paste the client reply first.'
            : 'Your original request will be kept unchanged.';
  };

  const markResultsStale = () => {
    revision++;
    window.dispatchEvent(new Event('briefready:sourcechanged'));
    if (session) {
      get('#stale-note').hidden = false;
      editor.mark([]);
      syncResultActions();
    }
    document.querySelectorAll<HTMLInputElement>('.read-ack input, input[name^="decision-"]').forEach(input => {
      input.disabled = true;
    });
    document.querySelectorAll<HTMLButtonElement>('[id^="record-decision-"], [id^="clear-decision-"]').forEach(btn => {
      btn.disabled = true;
    });
    refreshReply();
  };

  const onManualSourceEdit = () => {
    if (internalEdit) return;
    isDemo = false;
    demoBanner.hidden = true;
    currentProvenance = provenanceOnManualEdit();
    markResultsStale();
    persist();
  };

  const setEditorProgrammatically = (text: string) => {
    internalEdit = true;
    try {
      editor.set(text);
    } finally {
      internalEdit = false;
    }
  };

  const editor = createEditor(
    get('#editor'),
    text => {
      get('#load-demo').hidden = Boolean(text.trim()) && !isDemo;
      get('#char-count').textContent = `${text.length.toLocaleString('en-US')} / 50,000`;
      onManualSourceEdit();
    },
    id => {
      activate('review');
      editor.highlightFinding(id);
      const target = document.getElementById(`finding-${id}`);
      if (target?.hidden) get<HTMLButtonElement>('#review-filter-all').click();
      document.querySelectorAll('.diagnostic.active-finding').forEach(el => el.classList.remove('active-finding'));
      const row = document.getElementById(`finding-${id}`);
      if (row) {
        row.classList.add('active-finding');
        row.focus();
        row.scrollIntoView({ block: 'center', behavior: 'instant' });
      }
    },
  );

  const inbox = createEvidenceInbox(entry => {
    if (busy || !entry.extraction) return false;
    isDemo = false;
    demoBanner.hidden = true;
    setEditorProgrammatically(entry.text);
    currentProvenance = entry.text === entry.extraction.text ? provenanceFromExtraction({ ...entry.extraction, humanReviewed: true }, editor.text()) : undefined;
    acceptedSources = [
      ...acceptedSources.filter(s => s.id !== `src:${entry.id}`),
      {
        id: `src:${entry.id}`,
        role: 'attachment',
        filename: entry.filename,
        format: entry.extraction.format,
        eligibility: 'accepted',
        text: entry.text,
        revisionIntroduced: Math.max(1, sessionHistory.length + 1),
        ...(entry.extraction.metadata.pages ? { pages: entry.extraction.metadata.pages } : {}),
      },
    ];
    markResultsStale();
    editor.focus();
    get('#live-status').textContent = 'Reviewed file text loaded. Clarify request to analyse; corrections do not retain original-file offsets.';
    persist();
    return true;
  });

  get('#clear-inbox').addEventListener('click', () => {
    if (!busy) inbox.clear();
  });

  const optionsFromUI = (): AnalyzeOptions => {
    const pt = projectType.value === 'website' ? 'website' : projectType.value === 'general' ? 'general' : 'auto';
    return {
      ...(pt !== 'auto' ? { pack: pt } : {}),
      declaredProjectType: pt,
      declaredContentOwner: get<HTMLInputElement>('#declared-owner').checked,
      referenceDate: get<HTMLInputElement>('#reference-date').value || undefined,
    };
  };

  const syncResultActions = () => {
    const controls = document.querySelectorAll<HTMLButtonElement>(
      '#panel-brief .question-copy-actions button, #panel-questions .question-copy-actions button, #results .position-button, #results .provenance-chip',
    );
    controls.forEach(control => { control.disabled = busy || !fresh(); });
  };

  const setBusy = (value: boolean) => {
    busy = value;
    button.disabled = value || !engine;
    loadFileButton.disabled = value;
    get<HTMLButtonElement>('#clear-saved-data').disabled = value;
    get<HTMLButtonElement>('#confirm-clear-workspace').disabled = value;
    syncResultActions();
    get<HTMLButtonElement>('#load-demo').disabled = value;
    get('#load-demo').hidden = Boolean(editor.text().trim()) && !isDemo;
    workerLoading.hidden = !value;
    get('#results').setAttribute('aria-busy', String(value));
    reply.readOnly = value;
    replyClient.disabled = value;
    replyOwner.disabled = value;
    document.querySelectorAll<HTMLInputElement>('.read-ack input, input[name^="decision-"]').forEach(input => {
      input.disabled = value || !fresh();
    });
    document.querySelectorAll<HTMLButtonElement>('[id^="clear-decision-"]').forEach(btn => {
      btn.disabled = value || !fresh();
    });
    if (value) {
      document.querySelectorAll<HTMLButtonElement>('[id^="record-decision-"]').forEach(btn => {
        btn.disabled = true;
      });
    }
    refreshReply();
  };

  const selectRange = (start: number, end: number) => {
    if (session && fresh()) editor.select(start, end);
    else get('#live-status').textContent = 'Source changed. Clarify again before selecting evidence.';
  };

  const handleSelectTransition = (nextIndex: number) => {
    transitionIndex = nextIndex;
    renderScopeChangesPanel(sessionHistory, transitionIndex, handleSelectTransition, selectRange, decisionHistory);
    persist();
  };

  const recordDecision = (conflictId: string, selectedDiagnosticId?: string, rationale?: string) => {
    if (!engine || busy || !session || !fresh()) return;
    const currentActive = activeDecisionForConflict(session.analysis, decisionHistory, conflictId);
    if (selectedDiagnosticId !== undefined && currentActive?.selectedDiagnosticId === selectedDiagnosticId) return;
    if (selectedDiagnosticId === undefined && !currentActive) return;
    try {
      const next = reviewDecision(session.baseAnalysis, decisionHistory, { conflictId, selectedDiagnosticId, rationale });
      const latest = next.history[next.history.length - 1];
      decisionHistory = next.history;
      if (latest) {
        sessionHistory = appendDecision(sessionHistory, next.analysis, latest.id);
        transitionIndex = Math.max(0, sessionHistory.length - 2);
      }
      session = { ...session, analysis: next.analysis };
      render(true);
      persist();
      const active = activeDecisionForConflict(next.analysis, decisionHistory, conflictId);
      announce(next.analysis, active ? 'Conflict decision recorded.' : 'Conflict decision cleared.');
    } catch (error) {
      showError('#error', error);
    }
  };

  const render = (preserveDraft = false) => {
    if (!session) return;
    const conflictIds = new Set(session.analysis.conflicts.flatMap(c => c.evidence.map(e => e.diagnosticId)));
    editor.mark(session.analysis.diagnostics, conflictIds);
    renderResults(
      session.analysis,
      selectRange,
      (id, read) => {
        void acknowledge(id, read);
      },
      preserveDraft,
      session.provenance,
      sessionHistory,
      transitionIndex,
      handleSelectTransition,
      decisionHistory,
      recordDecision,
      id => editor.highlightFinding(id),
    );
    syncResultActions();
    refreshReply();
  };

  const announce = (r: Analysis, prefix = 'Analysis complete.') => {
    get('#live-status').textContent = `${prefix} ${r.diagnostics.length} diagnostics. ${r.settled} of ${r.total} decisions settled. ${r.gate === 'READY' ? 'READY FOR REVIEW' : 'BLOCKED'}.`;
  };

  const showError = (selector: string, error: unknown) => {
    get(selector).hidden = false;
    get(selector).textContent = error instanceof Error ? error.message : 'The local check failed. Please try again.';
    if (selector === '#error') retryWorker.hidden = false;
  };

  const bootWorker = () => {
    try {
      engine?.dispose();
      engine = new EngineClient();
      button.disabled = true;
      retryWorker.hidden = true;
      void engine
        .ready()
        .then(() => {
          button.disabled = false;
          get('#error').hidden = true;
          retryWorker.hidden = true;
          document.body.dataset.workerReady = 'true';
          get('#live-status').textContent = 'Local worker ready. Nothing leaves this browser.';
        })
        .catch(error => {
          button.disabled = false;
          document.body.dataset.workerReady = 'false';
          showError('#error', error);
        });
    } catch {
      showError('#error', new Error('The local worker could not start. Enable browser Web Worker support and reload.'));
      button.disabled = true;
    }
  };
  bootWorker();
  retryWorker.addEventListener('click', bootWorker);

  const handleIncomingFile = async (file: File): Promise<void> => {
    if (busy) return;
    if (!inbox.canAdd()) {
      get('#live-status').textContent = 'Inbox limit reached. Remove an item before importing another.';
      return;
    }
    setBusy(true);
    get('#live-status').textContent = `Reading ${file.name} locally…`;
    try {
      const extracted = await extractFile(file);
      get('#error').hidden = true;
      inbox.add(file, extracted);
      get('#live-status').textContent = 'Extraction ready in the inbox. Your current request is unchanged.';
    } catch (error) {
      inbox.add(file, undefined, error instanceof Error ? error.message : 'Extraction failed.');
      get('#live-status').textContent = 'File extraction failed. Your current request is unchanged.';
    } finally {
      setBusy(false);
    }
  };

  loadFileButton.addEventListener('click', () => {
    if (!busy) fileInput.click();
  });
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (file) void handleIncomingFile(file);
  });

  const inboxEl = get('#evidence-inbox');
  inboxEl.addEventListener('dragover', event => {
    event.preventDefault();
    inboxEl.classList.add('drop-active');
  });
  inboxEl.addEventListener('dragleave', () => {
    inboxEl.classList.remove('drop-active');
  });
  inboxEl.addEventListener('drop', event => {
    event.preventDefault();
    inboxEl.classList.remove('drop-active');
    const file = event.dataTransfer?.files?.[0];
    if (file) void handleIncomingFile(file);
  });

  get('#dismiss-onboarding').addEventListener('click', () => {
    onboardingDismissed = true;
    syncOnboarding();
    persist();
    reopenOnboarding.focus();
  });
  reopenOnboarding.addEventListener('click', () => {
    onboardingDismissed = false;
    syncOnboarding();
    persist();
    get('#dismiss-onboarding').focus();
  });

  get('#load-demo').addEventListener('click', () => {
    if (busy) return;
    if (editor.text().trim() && !isDemo) return;
    isDemo = true;
    demoBanner.hidden = false;
    currentProvenance = provenanceOnClear();
    setEditorProgrammatically(GUIDED_DEMO_TEXT);
    get<HTMLInputElement>('#declared-owner').checked = false;
    get<HTMLInputElement>('#reference-date').value = '';
    markResultsStale();
    void run();
  });

  const resetWorkspace = () => {
    inbox.clear();
    clearStructuredDraft();
    sessionHistory = [];
    transitionIndex = 0;
    decisionHistory = [];
    acceptedSources = [];
    isDemo = false;
    demoBanner.hidden = true;
    currentProvenance = provenanceOnClear();
    setEditorProgrammatically('');
    session = undefined;
    get('#load-demo').hidden = false;
    get('#results').hidden = true;
    get('#error').hidden = true;
    retryWorker.hidden = true;
    get('#reply-error').hidden = true;
    get('#patch-summary').hidden = true;
    get<HTMLInputElement>('#declared-owner').checked = false;
    get<HTMLInputElement>('#reference-date').value = '';
    projectType.value = 'auto';
    reply.value = '';
    replyClient.checked = false;
    replyOwner.checked = false;
    refreshReply();
    editor.focus();
  };

  const clearButton = get<HTMLButtonElement>('#clear-saved-data');
  const clearConfirmation = get('#clear-workspace-confirmation');
  const confirmClear = get<HTMLButtonElement>('#confirm-clear-workspace');
  const cancelClear = get<HTMLButtonElement>('#cancel-clear-workspace');
  const closeClearConfirmation = () => {
    clearConfirmation.hidden = true;
    clearButton.setAttribute('aria-expanded', 'false');
  };
  clearButton.addEventListener('click', () => {
    if (busy) return;
    if (!clearConfirmation.hidden) {
      closeClearConfirmation();
      return;
    }
    clearConfirmation.hidden = false;
    clearButton.setAttribute('aria-expanded', 'true');
    cancelClear.focus();
  });
  cancelClear.addEventListener('click', () => {
    closeClearConfirmation();
    clearButton.focus();
  });
  confirmClear.addEventListener('click', () => {
    if (busy) return;
    closeClearConfirmation();
    clearSavedSession();
    resetWorkspace();
    get('#live-status').textContent = 'Workspace and saved browser data cleared.';
  });

  for (const id of ['project-type', 'declared-owner', 'reference-date']) {
    get(`#${id}`).addEventListener('change', () => {
      markResultsStale();
      persist();
    });
  }
  for (const control of [reply, replyClient, replyOwner]) control.addEventListener('input', refreshReply);
  button.addEventListener('click', () => {
    void run();
  });
  apply.addEventListener('click', () => {
    void patch();
  });

  async function run(): Promise<void> {
    if (!engine || busy) return;
    const version = revision;
    const source = editor.text();
    const options = optionsFromUI();
    const runProvenance = provenanceOnAnalyze(currentProvenance, source);
    const readIds = session?.analysis.source === source ? session.readIds : [];
    setBusy(true);
    button.textContent = 'Reading locally…';
    get('#error').hidden = true;
    get('#live-status').textContent = 'Checking source wording in the local worker…';
    try {
      const r = await engine.analyze(source, options, readIds);
      if (version !== revision) {
        get('#live-status').textContent = 'The input changed while reading. Clarify again for current results.';
        return;
      }
      const typedSource: SourceRecord = {
        id: 'src:request:1',
        role: 'request',
        format: currentProvenance?.format ?? 'typed',
        eligibility: 'accepted',
        text: source,
        revisionIntroduced: 1,
        ...(currentProvenance?.pdf?.pages ? { pages: currentProvenance.pdf.pages } : {}),
      };
      acceptedSources = [typedSource, ...acceptedSources.filter(s => s.role !== 'request')];
      const enriched: Analysis = { ...r, sources: acceptedSources };
      const sameSource = session?.analysis.source === source && session.analysis.packId === enriched.packId;
      if (!sameSource) {
        sessionHistory = startHistory(enriched);
        transitionIndex = 0;
        decisionHistory = [];
      }
      const effective = decisionHistory.length ? applyDecisionHistory(enriched, decisionHistory) : enriched;
      session = {
        baseAnalysis: enriched,
        analysis: effective,
        options,
        readIds: r.diagnostics.filter(d => d.ruleId === 'BR-000' && d.readByYou).map(d => d.id),
        revision,
        provenance: runProvenance,
      };
      document.body.dataset.workerReady = 'true';
      get('#patch-summary').hidden = true;
      get('#reply-error').hidden = true;
      render(sameSource);
      persist();
      announce(effective);
      window.dispatchEvent(new CustomEvent('briefready:analysis', { detail: effective }));
      get('#results-title').focus({ preventScroll: true });
      get('#results').scrollIntoView({ behavior: 'instant', block: 'start' });
    } catch (error) {
      showError('#error', error);
      get('#live-status').textContent = 'Request could not be analysed.';
    } finally {
      setBusy(false);
      button.textContent = 'Clarify request ↗';
    }
  }

  async function patch(): Promise<void> {
    if (!engine || busy || !session || !fresh() || !replyClient.checked) return;
    const baseline = session;
    const version = revision;
    const request: PatchInput = {
      source: baseline.analysis.source,
      reply: reply.value,
      options: baseline.options,
      replyAuthor: 'client',
      declareReplyContentOwner: replyOwner.checked,
      readByYouIds: baseline.readIds,
    };
    setBusy(true);
    apply.textContent = 'Applying locally…';
    get('#reply-error').hidden = true;
    try {
      const p: PatchOutput = await engine.patch(request);
      if (version !== revision) {
        get('#live-status').textContent = 'The request changed while applying the reply. No patch was committed; clarify again.';
        return;
      }
      setEditorProgrammatically(p.source);
      const nextProvenance = provenanceOnPatch(baseline.provenance, baseline.analysis.source, p.source);
      currentProvenance = nextProvenance;
      const replySource: SourceRecord = {
        id: `src:reply:${sessionHistory.length + 1}`,
        role: 'reply',
        format: 'typed',
        eligibility: 'accepted',
        text: request.reply,
        revisionIntroduced: sessionHistory.length + 1,
      };
      acceptedSources = [...acceptedSources, replySource];
      const enrichedBase: Analysis = { ...p.analysis, sources: acceptedSources };
      const effective = decisionHistory.length ? applyDecisionHistory(enrichedBase, decisionHistory) : enrichedBase;
      const enrichedPatch: PatchOutput = {
        ...p,
        analysis: effective,
        brief: effective.brief,
        gate: effective.gate,
        blockers: effective.blockers,
        beforeSettled: baseline.analysis.settled,
        afterSettled: effective.settled,
        fieldChanges: fieldDiff(baseline.analysis, effective),
      };
      sessionHistory = appendReply(sessionHistory, enrichedPatch);
      transitionIndex = Math.max(0, sessionHistory.length - 2);
      revision++;
      session = {
        baseAnalysis: enrichedBase,
        analysis: effective,
        options: p.options,
        readIds: p.analysis.diagnostics.filter(d => d.ruleId === 'BR-000' && d.readByYou).map(d => d.id),
        revision,
        provenance: nextProvenance,
      };
      get<HTMLInputElement>('#declared-owner').checked = Boolean(p.options.declaredContentOwner);
      reply.value = '';
      replyClient.checked = false;
      replyOwner.checked = false;
      render(true);
      renderPatchSummary(enrichedPatch);
      persist();
      window.dispatchEvent(new CustomEvent('briefready:patch', { detail: { reply: request.reply, owner: Boolean(request.declareReplyContentOwner && p.options.declaredContentOwner) } }));
      window.dispatchEvent(new CustomEvent('briefready:analysis', { detail: effective }));
      announce(effective, 'Reply applied.');
      get('#results-title').focus({ preventScroll: true });
      get('#results').scrollIntoView({ behavior: 'instant', block: 'start' });
    } catch (error) {
      showError('#reply-error', error);
      get('#live-status').textContent = 'Reply was not applied. Your original request and reply are unchanged.';
    } finally {
      setBusy(false);
      apply.textContent = 'Apply client reply ↗';
    }
  }

  async function acknowledge(id: string, read: boolean): Promise<void> {
    if (!engine || busy || !session || !fresh()) return;
    const baseline = session;
    const version = revision;
    const readIds = read ? [...new Set([...baseline.readIds, id])] : baseline.readIds.filter(item => item !== id);
    setBusy(true);
    try {
      const r = await engine.analyze(baseline.analysis.source, baseline.options, readIds);
      if (version !== revision) return;
      const enriched = { ...r, sources: acceptedSources };
      const effective = decisionHistory.length ? applyDecisionHistory(enriched, decisionHistory) : enriched;
      session = { ...baseline, baseAnalysis: enriched, analysis: effective, readIds, provenance: provenanceOnAcknowledge(baseline.provenance) };
      render(true);
      persist();
      const control = Array.from(document.querySelectorAll<HTMLInputElement>('.read-ack input')).find(input => input.dataset.diagnosticId === id);
      queueMicrotask(() => control?.focus({ preventScroll: true }));
      announce(effective, read ? 'Human read acknowledged.' : 'Human read acknowledgement removed.');
    } catch (error) {
      showError('#error', error);
      if (session === baseline) render(true);
    } finally {
      setBusy(false);
    }
  }

  window.addEventListener('briefready:load', event => {
    if (busy) return;
    const detail = (event as CustomEvent<{ text: string; owner: boolean }>).detail;
    currentProvenance = provenanceOnClear();
    setEditorProgrammatically(detail.text);
    markResultsStale();
    get<HTMLInputElement>('#declared-owner').checked = detail.owner;
    void run();
  });

  const tabs = ['review', 'brief', 'questions', 'ledger', 'changes'];
  function activate(name: string, focus = false): void {
    for (const tab of tabs) {
      const active = tab === name;
      const control = get<HTMLButtonElement>(`#tab-${tab}`);
      control.setAttribute('aria-selected', String(active));
      control.tabIndex = active ? 0 : -1;
      get(`#panel-${tab}`).hidden = !active;
      if (active && focus) control.focus();
    }
  }
  tabs.forEach((name, i) => {
    const tab = get(`#tab-${name}`);
    tab.addEventListener('click', () => activate(name));
    tab.addEventListener('keydown', event => {
      let index: number | undefined;
      if (event.key === 'ArrowRight') index = (i + 1) % tabs.length;
      if (event.key === 'ArrowLeft') index = (i + tabs.length - 1) % tabs.length;
      if (event.key === 'Home') index = 0;
      if (event.key === 'End') index = tabs.length - 1;
      if (index !== undefined) {
        event.preventDefault();
        activate(tabs[index] ?? 'review', true);
      }
    });
  });

  const saved = loadSavedSession();
  if (saved) {
    onboardingDismissed = saved.onboardingDismissed;
    isDemo = saved.isDemo;
    demoBanner.hidden = !isDemo;
    acceptedSources = saved.acceptedSources;
    decisionHistory = saved.decisionHistory;
    sessionHistory = saved.sessionHistory;
    transitionIndex = saved.transitionIndex;
    projectType.value = saved.options.declaredProjectType ?? 'auto';
    get<HTMLInputElement>('#declared-owner').checked = Boolean(saved.options.declaredContentOwner);
    get<HTMLInputElement>('#reference-date').value = saved.options.referenceDate ?? '';
    if (saved.sourceText) {
      setEditorProgrammatically(saved.sourceText);
      get('#char-count').textContent = `${saved.sourceText.length.toLocaleString('en-US')} / 50,000`;
    }
    if (saved.baseAnalysis && saved.analysis?.source === saved.sourceText) {
      session = {
        baseAnalysis: saved.baseAnalysis,
        analysis: saved.analysis,
        options: saved.options,
        readIds: saved.analysis.diagnostics.filter(d => d.ruleId === 'BR-000' && d.readByYou).map(d => d.id),
        revision,
      };
      render();
    }
  }
  syncOnboarding();

  window.addEventListener('pagehide', () => {
    engine?.dispose();
    inbox.dispose();
  });
}
