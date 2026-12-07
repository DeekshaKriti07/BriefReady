# BriefReady Production Readiness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove misleading/demo-only product behavior, complete the PDF's missing conflict-decision and history workflow, and ship a fully tested static BriefReady build without redesigning the existing UI.

**Architecture:** Preserve the current Vite/TypeScript/CodeMirror/Web Worker/Comlink architecture and visual system. Make coordinated contract changes first, then connect pure decision/history logic to the existing UI, migrate fixtures away from demo controls, and finish with factual copy, reachability cleanup, and release verification.

**Tech Stack:** TypeScript 7, Vite 8, Zod 4, CodeMirror 6, Web Worker + Comlink, PDF.js, Mammoth, Vitest, fast-check, Playwright, axe, Netlify static configuration.

**Spec:** `docs/superpowers/specs/2026-12-07-production-readiness-design.md`

## Global Constraints

- Preserve the current theme, palette, typography, particle hero, motion, buttons, cards, tabs, inputs, spacing, responsive layout, public pages, and footer.
- Reuse existing UI components and CSS patterns; do not introduce a visual redesign or component library.
- Remove product examples, demo reply, sample dropdown, exposed rule-pack selector, interpretation scanner, readiness percentages/delta points, stale claims, and unnecessary onboarding/settings disclosures.
- Every settled field must reference a verified quote and exact location; otherwise it remains `To be confirmed`.
- Unreviewed extracted text never counts as evidence.
- Conflicts begin with nothing selected and are never resolved by upload time, file order, or source order.
- Manual brief edits remain labelled `Filled by you` and never become engine evidence.
- Machine gate values remain `READY | BLOCKED`; the UI says `READY FOR REVIEW | BLOCKED` and explains the limitation.
- JSON schema advances to `1.2.0`; no supported external compatibility promise exists for the current preview schema.
- Website coverage is the strong release claim. General-pack results remain conservative and make no broad completeness claim.
- No backend, authentication, cloud persistence, analytics, AI service call, OCR, pricing, feasibility, or delivery-management feature is added.
- No hard-coded test counts, accuracy claims, research results, adoption claims, or performance metrics appear in product or README copy.

## Review Focus

- Source changes after a reviewed conflict decision must invalidate the active decision without deleting its history; Task 3 tests this.
- Multiple conflicts and multiple reply revisions must keep independent current choices and ordered history; Tasks 3 and 4 test this.
- Empty/scanned/malformed/oversized imports must preserve the current request and remain unusable until reviewed; Task 7 tests this.
- Unicode, emoji, RTL text, and UTF-16 offsets must retain exact quote identity through analysis and export; Tasks 1 and 6 test this.
- Rapid repeated Clarify/Apply/Record actions must not commit stale worker results or duplicate history; Tasks 3, 4, and 9 test this.

---

### Task 1: Remove False Readiness Metrics from Contracts

**Files:**
- Modify: `src/contract/schemas.ts`
- Modify: `src/engine/analyze.ts`
- Modify: `src/patch/apply.ts`
- Modify: `src/patch/review.ts`
- Modify: `src/ui/exports.ts`
- Modify: `tests/unit/contract.test.ts`
- Modify: `tests/unit/engine.test.ts`
- Modify: `tests/unit/patch.test.ts`
- Modify: `tests/unit/json-export.test.ts`
- Modify: `tests/property/invariants.test.ts`
- Modify: `tests/property/patch.test.ts`

**Interfaces:**
- `Analysis` retains `settled`, `total`, `blockers`, and `gate`; removes `percent`.
- `ReadinessSchema` retains `settled`, `total`, and `gate`; removes `percent`.
- `PatchResult` retains `beforeSettled`, `afterSettled`, `total`, `gate`, and `blockers`; removes `deltaPoints`.
- `JsonExportSchema.schemaVersion` becomes literal `1.2.0`.

- [ ] **Step 1: Change contract tests to reject `percent` and `deltaPoints` and require schema version `1.2.0`**

Add exact assertions that `AnalysisSchema`, `PatchResultSchema`, and `JsonExportSchema` reject the removed fields and still validate count/gate consistency.

- [ ] **Step 2: Run the focused tests and verify RED**

Run: `pnpm exec vitest run tests/unit/contract.test.ts tests/unit/engine.test.ts tests/unit/patch.test.ts tests/unit/json-export.test.ts tests/property/invariants.test.ts tests/property/patch.test.ts`

Expected: failures reference `percent`, `deltaPoints`, and schema version `1.1.0`.

- [ ] **Step 3: Migrate schemas, engine, patch output, and JSON export**

Remove percentage calculations and delta-point validation. Preserve the rule that `READY` is equivalent to an empty blocker list and that settled/total counts match the brief.

- [ ] **Step 4: Add Unicode/UTF-16 export regression**

Assert that an emoji or RTL source quote retains exact `text`, `start`, and `end` through `buildJsonExport()` without any percentage field.

- [ ] **Step 5: Run focused tests and typecheck**

Run: `pnpm exec vitest run tests/unit/contract.test.ts tests/unit/engine.test.ts tests/unit/patch.test.ts tests/unit/json-export.test.ts tests/property/invariants.test.ts tests/property/patch.test.ts && pnpm typecheck`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/contract/schemas.ts src/engine/analyze.ts src/patch/apply.ts src/patch/review.ts src/ui/exports.ts tests/unit/contract.test.ts tests/unit/engine.test.ts tests/unit/patch.test.ts tests/unit/json-export.test.ts tests/property/invariants.test.ts tests/property/patch.test.ts
git commit -m "refactor: replace readiness percentages with factual status"
```

### Task 2: Deterministic Internal Pack Selection

**Files:**
- Create: `src/engine/select-pack.ts`
- Modify: `src/engine/analyze.ts`
- Modify: `src/contract/schemas.ts`
- Create: `tests/unit/select-pack.test.ts`
- Modify: `tests/unit/engine.test.ts`

**Interfaces:**
- Produce: `selectPackId(source: string): 'website' | 'general'`.
- `AnalyzeOptions.pack` remains an optional internal override for tests and integrations.
- `analyze(source, {})` calls `selectPackId(source)` when no override is supplied.

- [ ] **Step 1: Write failing selection tests**

Cover case-insensitive explicit terms `website`, `web site`, `webpage`, `web page`, and website URL/build wording; assert unrelated project text falls back to `general`; assert words such as `webinar` do not select Website.

- [ ] **Step 2: Run focused tests and verify RED**

Run: `pnpm exec vitest run tests/unit/select-pack.test.ts tests/unit/engine.test.ts`

Expected: module/function missing.

- [ ] **Step 3: Implement token-based selection and integrate it**

Use the engine tokenizer rather than substring guessing. Preserve explicit option override behavior.

- [ ] **Step 4: Add conservative General-pack assertions**

For a non-website request, assert the General pack is reported, unsupported fields remain unresolved, and no fabricated deliverable is emitted.

- [ ] **Step 5: Run focused tests and typecheck**

Run: `pnpm exec vitest run tests/unit/select-pack.test.ts tests/unit/engine.test.ts && pnpm typecheck`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/engine/select-pack.ts src/engine/analyze.ts src/contract/schemas.ts tests/unit/select-pack.test.ts tests/unit/engine.test.ts
git commit -m "feat: select rule packs without exposing engine internals"
```

### Task 3: Reviewed Conflict Decisions and Decision History

**Files:**
- Modify: `src/contract/schemas.ts`
- Create: `src/decisions/review.ts`
- Create: `tests/unit/decision-review.test.ts`
- Modify: `tests/property/invariants.test.ts`
- Modify: `tests/unit/json-export.test.ts`

**Interfaces:**
- Produce `DecisionRecordSchema` with `id`, `conflictId`, `slot`, optional `selectedDiagnosticId`, optional exact `quote`, `revision`, optional `previousId`, `status: 'selected' | 'cleared'`, and `reviewedByUser: true`.
- Produce `DecisionInput = { conflictId: string; selectedDiagnosticId?: string }`.
- Produce `reviewDecision(base: Analysis, history: DecisionRecord[], input: DecisionInput): { analysis: Analysis; history: DecisionRecord[] }`.
- The latest record for a conflict determines its active choice; earlier records remain unchanged.

- [ ] **Step 1: Write failing unit tests for no preselection and reviewed selection**

From `website. 5 pages. 8 pages.`, assert the base field is unresolved and blocked. Record the `5 pages` diagnostic and assert the returned field is settled from that exact quote/evidence ID, the conflict blocker clears, and the conflict evidence remains present.

- [ ] **Step 2: Add failing history, clear, stale, and order-independence tests**

Assert changing to `8 pages` appends a record with `previousId`; clearing appends a `cleared` record and restores the blocker; a diagnostic not in the conflict is rejected; reordered evidence produces no automatic choice; source/diagnostic changes keep history but reject it as active.

- [ ] **Step 3: Run focused tests and verify RED**

Run: `pnpm exec vitest run tests/unit/decision-review.test.ts tests/property/invariants.test.ts tests/unit/json-export.test.ts`

Expected: missing schemas and review function.

- [ ] **Step 4: Implement append-only decision review**

Always rebuild the effective analysis from `base` plus the latest valid decision per conflict. Generate stable IDs from conflict ID and revision; do not use wall-clock time. Recompute brief field, questions for the resolved slot, settled count, blockers, and gate.

- [ ] **Step 5: Extend JSON export with decision history**

Add `decisionHistory` to schema `1.2.0`. Validate every selected record against conflict evidence and exact source quote; a cleared record has no diagnostic/quote.

- [ ] **Step 6: Add property coverage for multiple independent conflicts**

Assert choices for different slots do not overwrite one another and every settled conflicted field has a current selected record with exact evidence.

- [ ] **Step 7: Run focused tests and typecheck**

Run: `pnpm exec vitest run tests/unit/decision-review.test.ts tests/property/invariants.test.ts tests/unit/json-export.test.ts && pnpm typecheck`

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add src/contract/schemas.ts src/decisions/review.ts tests/unit/decision-review.test.ts tests/property/invariants.test.ts tests/unit/json-export.test.ts
git commit -m "feat: record reviewed conflict decisions with history"
```

### Task 4: Multi-Revision Reply and Scope History

**Files:**
- Create: `src/history/session-history.ts`
- Modify: `src/ui/app.ts`
- Modify: `src/ui/intelligence-panels.ts`
- Modify: `src/ui/results.ts`
- Create: `tests/unit/session-history.test.ts`
- Modify: `tests/unit/reply-mapping.test.ts`
- Modify: `tests/e2e/workspace.spec.ts`

**Interfaces:**
- Produce `SessionRevision = { version: number; kind: 'analysis' | 'reply' | 'decision'; analysis: Analysis; patch?: PatchOutput; decisionRecordId?: string }`.
- Produce pure helpers `startHistory(analysis)`, `appendReply(history, patch)`, and `appendDecision(history, analysis, decisionRecordId)`.
- `renderScopeChanges` consumes the selected adjacent revision pair and decision history.

- [ ] **Step 1: Write failing history tests**

Assert monotonically increasing versions, immutable earlier revisions, two successive replies, a conflict decision between replies, and rejection of a patch whose source does not extend the current revision.

- [ ] **Step 2: Run focused tests and verify RED**

Run: `pnpm exec vitest run tests/unit/session-history.test.ts tests/unit/reply-mapping.test.ts`

Expected: missing history module.

- [ ] **Step 3: Implement pure session-history helpers**

Do not persist to storage. Preserve source, mappings, blockers, and decision record references for every revision.

- [ ] **Step 4: Replace single `changeView` state in `app.ts`**

Store revision history and selected transition index. Reset history only on Clear or a fresh analysis; source edits mark it stale without silently deleting the visible prior history.

- [ ] **Step 5: Add existing-style Previous/Next buttons to Scope Changes**

Reuse `.secondary-button` and current card/textarea patterns. Show `vN → vN+1`, kind, source comparison, field/blocker changes, mapping, and decision change. No select/dropdown or modal.

- [ ] **Step 6: Add E2E coverage for two replies and one decision**

Fill actual request/reply controls directly. Assert navigation across revisions, original source preservation, and ambiguous reply content remaining unresolved.

- [ ] **Step 7: Run focused tests and typecheck**

Run: `pnpm exec vitest run tests/unit/session-history.test.ts tests/unit/reply-mapping.test.ts && pnpm typecheck`

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add src/history/session-history.ts src/ui/app.ts src/ui/intelligence-panels.ts src/ui/results.ts tests/unit/session-history.test.ts tests/unit/reply-mapping.test.ts tests/e2e/workspace.spec.ts
git commit -m "feat: retain reviewed reply and decision revisions"
```

### Task 5: Surgical UI Cleanup Without Redesign

**Files:**
- Modify: `src/ui/core-shell.ts`
- Modify: `src/ui/app.ts`
- Modify: `src/ui/results.ts`
- Modify: `src/ui/intelligence-panels.ts`
- Modify: `src/ui/base.css`
- Modify: `src/ui/judging-theme.css`
- Modify: `src/core-entry.ts`
- Delete: `src/ui/source-scanner.ts`
- Delete: `src/ui/scanner-plan.ts`
- Delete: `src/ui/scanner-example.css`
- Modify: `tests/unit/core-isolation.test.ts`
- Modify: `tests/unit/cleanup-check.test.ts`
- Modify: `tests/e2e/judging.spec.ts`
- Modify: `tests/e2e/workspace.spec.ts`

**Interfaces:**
- Existing element IDs for retained primary controls remain stable where possible.
- Add decision controls under `#panel-ledger` using existing form/button/card classes.
- Remove `#pack`, `#try-example`, `#sample-request`, `#demo-reply`, `#interpretation-example` and their listeners.

- [ ] **Step 1: Change DOM/isolation tests to forbid removed controls and scanner modules**

Assert the shell has no sample/demo/pack/scanner controls, retained controls remain, and motion/marketing modules still load.

- [ ] **Step 2: Change E2E setup to fill real controls**

Replace every click on sample/demo loaders with CodeMirror/textarea input. Assert no forbidden controls exist and the same analysis/reply outcomes occur from real input.

- [ ] **Step 3: Run focused tests and verify RED**

Run: `pnpm exec vitest run tests/unit/core-isolation.test.ts tests/unit/cleanup-check.test.ts`

Expected: forbidden controls/modules still present.

- [ ] **Step 4: Simplify the shell**

Remove sample/demo/pack/scanner markup. Convert onboarding to short static copy or remove repeated copy. Render content-owner declaration and reference date inline beneath the editor using existing label/control classes; do not put them in a disclosure.

- [ ] **Step 5: Remove obsolete app listeners and constants**

Delete embedded sample strings and event handlers. `optionsFromUI()` supplies declarations only; pack selection is internal.

- [ ] **Step 6: Render factual readiness status**

Replace percentage meter with gate, settled/total sentence, named blockers, and exact limitation. Render machine `READY` as `READY FOR REVIEW`.

- [ ] **Step 7: Add reviewed decision controls to the ledger**

Use unselected radios for verified claims and a disabled-until-selected existing-style button. Provide current choice, append-only history, change, and clear actions without a modal or dropdown.

- [ ] **Step 8: Remove orphan scanner code and selectors**

Delete only scanner files/selectors/imports. Preserve all current theme, marketing, particle, heading-motion, Pixel Trail, button, card, tab, and responsive styles.

- [ ] **Step 9: Run focused tests, cleanup check, and typecheck**

Run: `pnpm exec vitest run tests/unit/core-isolation.test.ts tests/unit/cleanup-check.test.ts && node scripts/check-cleanup.mjs && pnpm typecheck`

Expected: PASS with no orphan source files.

- [ ] **Step 10: Commit**

```bash
git add src/ui/core-shell.ts src/ui/app.ts src/ui/results.ts src/ui/intelligence-panels.ts src/ui/base.css src/ui/judging-theme.css src/core-entry.ts tests/unit/core-isolation.test.ts tests/unit/cleanup-check.test.ts tests/e2e/judging.spec.ts tests/e2e/workspace.spec.ts
git add -u src/ui/source-scanner.ts src/ui/scanner-plan.ts src/ui/scanner-example.css
git commit -m "refactor: remove demo-only workspace controls"
```

### Task 6: Complete Markdown, Text, and JSON Exports

**Files:**
- Modify: `src/ui/exports.ts`
- Modify: `src/ui/structured-brief.ts`
- Modify: `src/ui/results.ts`
- Modify: `src/contract/schemas.ts`
- Modify: `tests/unit/json-export.test.ts`
- Create: `tests/unit/text-exports.test.ts`
- Modify: `tests/e2e/judging.spec.ts`

**Interfaces:**
- Produce `formatReviewedMarkdown(analysis, draft, decisionHistory, revisions): string`.
- Produce `formatReviewedText(analysis, draft, decisionHistory, revisions): string`.
- Keep `formatAnalysisJson(...)` as verified machine-readable export with schema `1.2.0`.

- [ ] **Step 1: Write failing exact-format tests**

Assert Markdown and text include brief, checklist, questions, blockers, conflict choices, revision summary, verified/manual labels, and no readiness percentage. Assert JSON contains verified evidence/history and keeps manual edits in a separate labelled section or excludes them consistently.

- [ ] **Step 2: Run focused tests and verify RED**

Run: `pnpm exec vitest run tests/unit/text-exports.test.ts tests/unit/json-export.test.ts`

Expected: new formatters missing and JSON version/history incomplete.

- [ ] **Step 3: Implement pure formatters**

Use stable ordering and `\n` output. Never turn `Filled by you` text into verified evidence.

- [ ] **Step 4: Add explicit existing-style export actions**

Add Copy Markdown, Download `.md`, Copy plain text, Download `.txt`, Download verified JSON, and Print. Use one shared download helper and current button classes; no menu/dropdown/dialog.

- [ ] **Step 5: Add browser tests for clipboard fallback and downloads**

Assert filenames, MIME types where observable, exact content markers, and no percentage fields.

- [ ] **Step 6: Run focused tests and typecheck**

Run: `pnpm exec vitest run tests/unit/text-exports.test.ts tests/unit/json-export.test.ts && pnpm typecheck`

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/ui/exports.ts src/ui/structured-brief.ts src/ui/results.ts src/contract/schemas.ts tests/unit/json-export.test.ts tests/unit/text-exports.test.ts tests/e2e/judging.spec.ts
git commit -m "feat: export reviewed briefs in all planned formats"
```

### Task 7: Real File Fixtures and Evidence Inbox Acceptance

**Files:**
- Create: `tests/fixtures/import/request.txt`
- Create: `tests/fixtures/import/request.md`
- Create: `tests/fixtures/import/request.docx`
- Create: `tests/fixtures/import/request.pdf`
- Create: `tests/fixtures/import/scanned-empty.pdf`
- Modify: `tests/e2e/workspace.spec.ts`
- Modify: `tests/unit/extract-text.test.ts`
- Modify: `tests/unit/extract-docx.test.ts`
- Modify: `tests/unit/extract-pdf.test.ts`
- Modify: `tests/unit/pdf-provenance.test.ts`

**Interfaces:**
- Fixtures contain non-sensitive synthetic wording and deterministic expected text.
- DOCX/PDF fixtures are generated by a committed deterministic fixture-generation script if binary diffs cannot be reviewed reliably.

- [ ] **Step 1: Add fixture manifest expectations before files**

Write tests for exact extracted text, format, trust, character count, PDF pages, and source locations for all four supported formats; scanned-empty PDF must remain unusable.

- [ ] **Step 2: Run focused tests and verify RED**

Run: `pnpm exec vitest run tests/unit/extract-text.test.ts tests/unit/extract-docx.test.ts tests/unit/extract-pdf.test.ts tests/unit/pdf-provenance.test.ts`

Expected: fixture files missing.

- [ ] **Step 3: Add safe deterministic fixtures**

Use the same request semantics across formats while preserving format-specific page/paragraph boundaries.

- [ ] **Step 4: Add Playwright import/review/use tests for every format**

For each format: upload, verify Use is disabled, compare extracted/original state, acknowledge review, use text, analyse, and jump to provenance. For malformed/empty/oversized input, assert the current editor text is preserved.

- [ ] **Step 5: Run extraction tests and typecheck**

Run: `pnpm exec vitest run tests/unit/extract-text.test.ts tests/unit/extract-docx.test.ts tests/unit/extract-pdf.test.ts tests/unit/pdf-provenance.test.ts && pnpm typecheck`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add tests/fixtures/import tests/e2e/workspace.spec.ts tests/unit/extract-text.test.ts tests/unit/extract-docx.test.ts tests/unit/extract-pdf.test.ts tests/unit/pdf-provenance.test.ts
git commit -m "test: verify every supported evidence import format"
```

### Task 8: Factual Product Copy and Documentation

**Files:**
- Modify: `src/ui/core-shell.ts`
- Modify: `src/ui/marketing.ts`
- Modify: `src/ui/public-content.ts`
- Modify: `src/ui/intelligence-panels.ts`
- Modify: `README.md`
- Modify: `docs/AI-USE.md`
- Modify: `tests/unit/public-site.test.ts`
- Modify: `tests/unit/release-acceptance.test.ts`
- Modify: `tests/e2e/public-site.spec.ts`

**Interfaces:**
- Public copy may describe only behavior backed by current code/tests.
- No hard-coded test count or success metric.

- [ ] **Step 1: Add copy regression tests**

Forbid `14%`, `57%`, accuracy/time-saving/adoption claims, “integration pending” for completed conflict/reply feeds, sample/demo instructions, and unsupported backend/OCR claims. Require local-processing limitations and `READY FOR REVIEW` explanation.

- [ ] **Step 2: Run focused tests and verify RED**

Run: `pnpm exec vitest run tests/unit/public-site.test.ts tests/unit/release-acceptance.test.ts`

Expected: stale/example/percentage copy found.

- [ ] **Step 3: Rewrite only inaccurate/redundant copy**

Preserve layout, headings, tone, visual hierarchy, and FAQ structure. Update Help steps to real input, conflict decisions, reply history, and exports. Remove “preview/pending” where false; retain honest no-account/no-persistence limitations.

- [ ] **Step 4: Replace temporary README**

Document actual scope, architecture, supported formats, commands, deployment, limitations, schema `1.2.0`, and verification commands. Do not claim current CI result in prose.

- [ ] **Step 5: Run focused tests and typecheck**

Run: `pnpm exec vitest run tests/unit/public-site.test.ts tests/unit/release-acceptance.test.ts && pnpm typecheck`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/ui/core-shell.ts src/ui/marketing.ts src/ui/public-content.ts src/ui/intelligence-panels.ts README.md docs/AI-USE.md tests/unit/public-site.test.ts tests/unit/release-acceptance.test.ts tests/e2e/public-site.spec.ts
git commit -m "docs: align product claims with verified behavior"
```

### Task 9: Hardening, Accessibility, and Stale-Result Safety

**Files:**
- Modify: `src/ui/app.ts`
- Modify: `src/worker-bridge/client.ts`
- Modify: `src/ui/base.css`
- Modify: `src/ui/results.ts`
- Modify: `tests/unit/watchdog.test.ts`
- Modify: `tests/unit/workspace-model.test.ts`
- Modify: `tests/e2e/judging.spec.ts`
- Modify: `tests/e2e/workspace.spec.ts`

**Interfaces:**
- Existing stale-result token/revision checks cover analysis, reply, and decision actions.
- Repeated actions are idempotent or disabled while busy.

- [ ] **Step 1: Add failing concurrency and stale-decision tests**

Cover rapid double Clarify, double Apply Reply, double Record Choice, worker response after source change, and conflict decision after source change.

- [ ] **Step 2: Run focused tests and verify RED**

Run: `pnpm exec vitest run tests/unit/watchdog.test.ts tests/unit/workspace-model.test.ts`

Expected: at least one missing stale/duplicate guard.

- [ ] **Step 3: Implement minimal guards**

Use the existing `busy`, revision, stale-result, and worker request-ID patterns. Never clear user text on a recoverable failure.

- [ ] **Step 4: Expand keyboard, axe, zoom, and overflow E2E**

Exercise every retained control and all five tabs at 375, 768, and 1440 widths; scan empty, loading/error where injectable, analysed, conflict-selected, reply-history, and export states. Check 200% zoom where Playwright can observe overflow/focus.

- [ ] **Step 5: Run focused tests and typecheck**

Run: `pnpm exec vitest run tests/unit/watchdog.test.ts tests/unit/workspace-model.test.ts && pnpm typecheck`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/ui/app.ts src/worker-bridge/client.ts src/ui/base.css src/ui/results.ts tests/unit/watchdog.test.ts tests/unit/workspace-model.test.ts tests/e2e/judging.spec.ts tests/e2e/workspace.spec.ts
git commit -m "fix: harden production workflow states"
```

### Task 10: Deployment and Judging Release Gate

**Files:**
- Modify: `package.json`
- Modify: `pnpm-lock.yaml`
- Modify: `scripts/check-cleanup.mjs`
- Modify: `scripts/check-public-site.mjs`
- Modify: `netlify.toml`
- Modify: `.github/workflows/ci.yml`
- Modify: `tests/unit/cleanup-check.test.ts`
- Modify: `tests/unit/security.test.ts`
- Modify: `tests/unit/release-acceptance.test.ts`

**Interfaces:**
- `pnpm verify` runs typecheck, unit/property tests, judging build, cleanup, and security checks.
- CI additionally installs Chromium and runs Playwright.

- [ ] **Step 1: Add release-script assertions**

Assert `package.json` has a single `verify` command, Netlify has explicit known-route rewrites plus real 404 behavior/security headers, and CI runs `pnpm verify` followed by E2E.

- [ ] **Step 2: Run focused tests and verify RED**

Run: `pnpm exec vitest run tests/unit/cleanup-check.test.ts tests/unit/security.test.ts tests/unit/release-acceptance.test.ts`

Expected: `verify` script/workflow shape missing.

- [ ] **Step 3: Update verification scripts and CI**

Keep frozen install in CI. Do not add deployment credentials or automatic production deployment.

- [ ] **Step 4: Run the complete local gate**

Run:

```bash
pnpm install --frozen-lockfile
pnpm verify
```

Expected: all commands exit 0; no orphan product modules; production `dist` contains `index.html`, `404.html`, worker assets, PDF worker, fonts, and required licences.

- [ ] **Step 5: Run Playwright on an authorised browser/CI runner**

Run: `pnpm test:e2e`

Expected: every test passes, including real-input flows, every import format, decision history, exports, accessibility, and responsive layouts.

- [ ] **Step 6: Inspect generated artifact and repository state**

Run: `git status --short`, `git diff --check`, and inspect `dist` routes/assets. Restore generated evidence files not intended for commit.

- [ ] **Step 7: Commit**

```bash
git add package.json pnpm-lock.yaml scripts/check-cleanup.mjs scripts/check-public-site.mjs netlify.toml .github/workflows/ci.yml tests/unit/cleanup-check.test.ts tests/unit/security.test.ts tests/unit/release-acceptance.test.ts
git commit -m "chore: add judging release verification gate"
```

- [ ] **Step 8: Push and monitor exact-commit CI**

Push the working branch, wait for all checks, fix any failure at its root, and confirm the green run's `headSha` equals the submitted commit.

- [ ] **Step 9: Optional separately authorised deployment verification**

Only if the user supplies/authorises a hosting target: deploy the exact green commit and verify routes, 404, headers, worker startup, imports, analysis, conflict choice, reply history, and exports on the live URL.

## Self-Review

- **Spec coverage:** Tasks cover metric removal, automatic pack selection, demo/dropdown/disclosure removal, conflict choice/history, multi-reply history, all exports, all import formats, factual copy, accessibility, stale-result safety, deployment artifact, and exact-commit CI.
- **Visual preservation:** No task changes the theme or reworks existing components. Task 5 explicitly preserves motion/marketing/theme modules and reuses current UI patterns.
- **Type consistency:** `DecisionRecord`, `SessionRevision`, schema `1.2.0`, count/gate status, and export inputs are introduced before consumers.
- **Review focus:** Each of the five high-risk input classes has an owning task and explicit test.
- **Proportion:** The plan specifies interfaces, test assertions, commands, and ownership without transcribing implementation bodies.
