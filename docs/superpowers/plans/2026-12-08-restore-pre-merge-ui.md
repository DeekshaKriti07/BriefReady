# Restore the Pre-Merge UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restore the interface from commit `166bece` without removing or weakening any functionality present on current `main`.

**Architecture:** Use `166bece` as a presentation reference, not as a code rollback. Preserve current state management and event handlers in `src/ui/app.ts`; restore the old shell and component structure around those bindings, and express post-merge controls through the old CSS/component vocabulary.

**Tech Stack:** TypeScript, DOM APIs, CodeMirror 6, CSS, Vitest, Playwright, Vite

**Spec:** `docs/superpowers/specs/2026-12-08-restore-pre-merge-ui-design.md`

## Global Constraints

- Preserve all current user-visible capabilities and all current evidence, provenance, conflict, persistence, extraction, export, and worker safeguards.
- Do not add a theme toggle or new visual language.
- Keep the current 50,000-character limits and source eligibility rules.
- Keep current stable IDs and accessibility semantics unless a failing presentation regression test requires a narrowly scoped change.
- Restrict production changes to UI presentation modules unless verification exposes a directly caused defect.

## Review Focus

- A restored session must expose all current controls without visually dominating the old shell.
- Worker loading, error, and retry states must remain perceivable and keyboard reachable.
- Onboarding and saved-data controls must fit the old privacy presentation and remain usable at 375 px.
- New project type and guided-demo actions must remain available without changing the old workspace hierarchy.
- Findings, conflicts, sources, and scope revisions must retain current evidence and navigation behavior after presentation changes.

---

### Task 1: Pin the legacy presentation contract

**Files:**
- Modify: `tests/e2e/judging-visuals.spec.ts`
- Modify: `tests/e2e/workspace.spec.ts`

**Interfaces:**
- Consumes: production DOM rendered by `coreShell` and `startApp`
- Produces: regression assertions for the pre-merge hierarchy and continued availability of post-merge controls

- [ ] **Step 1: Write failing assertions**

Add assertions that the workspace retains the pre-merge heading/body hierarchy and that current controls (`#project-type`, `#load-demo`, onboarding, persistence clearing, and worker retry) remain present and keyboard reachable in their restored locations.

- [ ] **Step 2: Verify the tests fail for the current merged presentation**

Run: `pnpm exec playwright test tests/e2e/judging-visuals.spec.ts tests/e2e/workspace.spec.ts`

Expected: FAIL on at least one newly asserted legacy presentation relationship, while existing behavior assertions still pass.

- [ ] **Step 3: Commit the red tests**

```bash
git add tests/e2e/judging-visuals.spec.ts tests/e2e/workspace.spec.ts
git commit -m "test: pin pre-merge workspace presentation"
```

### Task 2: Restore the pre-merge shell hierarchy

**Files:**
- Modify: `src/ui/core-shell.ts`
- Modify: `src/ui/base.css`
- Test: `tests/e2e/judging-visuals.spec.ts`
- Test: `tests/e2e/workspace.spec.ts`

**Interfaces:**
- Consumes: IDs and event bindings required by `startApp(shell: string): void`
- Produces: the `166bece` shell hierarchy with all current controls retained

- [ ] **Step 1: Restore the old shell structure**

Restore the privacy notice, workspace header, request-panel hierarchy, evidence inbox wording/layout, and status placement from `166bece`. Keep every current ID and required element; place project type, demo, onboarding, clear-saved-data, worker loading, and retry actions into existing legacy button, note, and settings patterns.

- [ ] **Step 2: Restore old CSS presentation**

Remove only post-merge presentation overrides that conflict with the legacy shell. Retain evidence-mark, completeness-score, active state, and drop-target rules required by current functionality, restyling them with existing colors and spacing if needed.

- [ ] **Step 3: Verify the focused regression tests pass**

Run: `pnpm exec playwright test tests/e2e/judging-visuals.spec.ts tests/e2e/workspace.spec.ts`

Expected: PASS.

- [ ] **Step 4: Commit the shell restoration**

```bash
git add src/ui/core-shell.ts src/ui/base.css tests/e2e/judging-visuals.spec.ts tests/e2e/workspace.spec.ts
git commit -m "fix: restore pre-merge workspace shell"
```

### Task 3: Reconcile dynamic panels with the legacy component language

**Files:**
- Modify: `src/ui/editor.ts`
- Modify: `src/ui/evidence-inbox.ts`
- Modify: `src/ui/exports.ts`
- Modify: `src/ui/intelligence-panels.ts`
- Modify: `src/ui/results.ts`
- Modify: `src/ui/structured-brief.ts`
- Modify only if binding placement requires it: `src/ui/app.ts`
- Test: `tests/e2e/full-journey.spec.ts`
- Test: `tests/e2e/workspace.spec.ts`

**Interfaces:**
- Consumes: current `Analysis`, source records, decision history, session history, and storage behavior
- Produces: current dynamic features rendered with the pre-merge cards, buttons, labels, notes, and panel spacing

- [ ] **Step 1: Add failing panel compatibility assertions**

Assert that current findings, reviewed imports, source provenance, decision controls, scope revisions, completeness text, and export actions remain present while using the legacy panel/card class hierarchy.

- [ ] **Step 2: Verify the new assertions fail**

Run: `pnpm exec playwright test tests/e2e/full-journey.spec.ts tests/e2e/workspace.spec.ts`

Expected: FAIL on a newly asserted legacy class/hierarchy relationship.

- [ ] **Step 3: Restore presentation without changing domain behavior**

Reconcile markup and classes module by module against `166bece`. Preserve all current data attributes, IDs, event contracts, quote/location output, conflict evidence, source eligibility, demo disclosure, completeness values, and export content.

- [ ] **Step 4: Verify panel and journey tests pass**

Run: `pnpm exec playwright test tests/e2e/full-journey.spec.ts tests/e2e/workspace.spec.ts`

Expected: PASS.

- [ ] **Step 5: Commit the dynamic-panel restoration**

```bash
git add src/ui/app.ts src/ui/editor.ts src/ui/evidence-inbox.ts src/ui/exports.ts src/ui/intelligence-panels.ts src/ui/results.ts src/ui/structured-brief.ts tests/e2e/full-journey.spec.ts tests/e2e/workspace.spec.ts
git commit -m "fix: align current features with legacy UI"
```

### Task 4: Validate responsive, accessible, and complete behavior

**Files:**
- Modify only for defects found in this task: `src/ui/base.css`, `src/ui/core-shell.ts`, or the directly affected UI renderer
- Test: existing unit, property, security, build, and Playwright suites

**Interfaces:**
- Consumes: completed restored UI
- Produces: verified release candidate with no feature rollback

- [ ] **Step 1: Run static and core verification**

Run: `pnpm verify`

Expected: exit code 0 with lint, typecheck, unit/property tests, judging build, cleanup, and security checks passing.

- [ ] **Step 2: Run the complete browser suite**

Run: `$env:CI='true'; pnpm test:e2e`

Expected: all Playwright tests pass at desktop and responsive viewports with no axe violations or horizontal overflow.

- [ ] **Step 3: Inspect generated screenshots**

Compare `evidence/visual-baselines/workspace-375.png`, `workspace-768.png`, `workspace-1440.png`, and matching result captures to the `166bece` presentation. Fix only discrepancies introduced by the merge while retaining current controls.

- [ ] **Step 4: Re-run verification after any visual correction**

Run: `pnpm verify` and then `$env:CI='true'; pnpm test:e2e`

Expected: both commands exit 0.

- [ ] **Step 5: Commit final corrections**

```bash
git add src tests evidence/visual-baselines
git commit -m "test: verify restored production interface"
```

