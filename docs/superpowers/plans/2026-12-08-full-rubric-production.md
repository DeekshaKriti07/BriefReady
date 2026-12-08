# BriefReady Full-Rubric Production Implementation Plan

**Spec:** `docs/superpowers/specs/2026-12-08-full-rubric-production-design.md`
**Branch:** `codex/full-rubric-production`

## Tasks

- **Phase 1 — P0 Release Blockers**
  - **Task 1**: Diagnose W3 E2E latency/stability, add worker/UI boundary instrumentation, verify W3 10/10 and full E2E 2x consecutively.
  - **Task 2**: Build central `assertEvidence()` guard (`src/engine/evidence-guard.ts`) and wire it into compiler, conflict decisions, exports, UI provenance, reply mapping, and checklist.
  - **Task 3**: Introduce `SourceRecord` identity, `pending_review` / `accepted` / `rejected` / `needs_review` eligibility, pack-version tracking, and multi-source provenance.
  - **Task 4**: Complete `DecisionRecord` ledger contract (`sourceId`, `rationale`, `decidedBy`, `timestamp`, `chosenQuoteRef`, `previousId`) and Ledger UI.
- **Phase 2 — Complete Functional Gaps**
  - **Task 5**: Request editor enhancements (`Auto/Website/General` selector, guided synthetic demo, 50k limit after benchmark, CodeMirror marks with icon/pattern differentiation and two-way mark ↔ card sync, loading/empty/failure states).
  - **Task 6**: Review panel multi-criteria filters (slot/type, status, severity), result count, clear filters, coherent selection.
  - **Task 7**: Questions & readiness (`completenessScore` with exact formula and real-value visual transition, P0 blocking, no duplicate questions, clipboard fallback).
  - **Task 8**: Evidence Inbox (drag/drop, keyboard picker, side-by-side original vs extracted, Accept/Reject/Edit/Re-review, OCR `needs_review`, zip-bomb/MIME/filename/size/page/6th-file guards).
  - **Task 9**: Reply mapping (`exact | candidate | needs_choice | unmapped` + user choice UI for ambiguous/multi-match + pronouns/"as discussed" + semantic diff).
  - **Task 10**: Startup error boundary, worker loading/retry UI, dismissible/reopenable onboarding, versioned `localStorage` persistence with clear-data confirmation and corruption fallback.
- **Phase 3 — Intelligence Coverage**
  - **Task 11**: Expand segmentation (bullets, numbered lists, Markdown tables, CRLF, Unicode, emoji, RTL).
  - **Task 12**: Expand Website rule pack (16 slots, vague terms, budgets/currencies, dates/relative dates, stakeholders, negations, lists).
  - **Task 13**: Expand typed conflict detection (numeric, budgets/currencies without unsafe conversion, dates, pages, boolean/negation, incompatible alternatives).
  - **Task 14**: Harden engine determinism, no shared state, prompt-injection literal safety.
- **Phase 4 — Accuracy & Adversarial Evaluation**
  - **Task 15–16**: Build ≥30-fixture synthetic gold set and deterministic accuracy evaluation script with CI thresholds.
  - **Task 17–18**: Expand fast-check property tests (all 10 required properties) and adversarial suite (10 MB file, zip-bomb, encrypted/scanned PDF, prompt injection, HTML/script, RTL, emoji, paraphrases).
- **Phase 5 — Performance & Accessibility**
  - **Task 19–20**: Benchmark harness (1k, 10k, 50k, 100k, 10 files, large PDF), lazy-load PDF.js & Mammoth, debounce/request-ID cancellation, chunk-size budget compliance.
  - **Task 21**: Axe, Lighthouse (a11y ≥95, perf recorded), contrast ≥4.5:1, responsive `360px/768px/1280px`, keyboard-only full journey.
- **Phase 6 — Security, Privacy, Exports & Docs**
  - **Task 22–24**: Real lint script, E2E network privacy interceptor, complete MD/TXT/JSON exports, `LICENSE`, README, demo script, limitations doc, architecture diagram, screenshots.
- **Phase 7–8 — Complete E2E, CI & Deployment**
  - **Task 25–27**: Complete 21-step Playwright journey, CI pipeline (lint, typecheck, unit, property, gold-set, perf, build, cleanup, security, Playwright, Lighthouse), deployment verification / blocker report, independent code review, and 63-point final audit.
