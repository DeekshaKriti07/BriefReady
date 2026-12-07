# Incremental Conflict Detection and Reply Mapping Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Integrate deterministic, polarity-aware, slot-aware conflicts and ambiguity-safe replies with current main's extraction, provenance, export, and UI behavior.

**Architecture:** Manually combine both branches' additive Zod contracts. Preserve raw quotes while deriving canonical scalar comparison keys, carry matcher polarity into diagnostics, keep additive list slots out of scalar conflict logic, and expose conflicts consistently through analysis, questions, UI, reply mapping, and JSON export.

**Tech Stack:** Strict TypeScript, Zod 4, Vitest 5, fast-check 4.

**Spec:** `docs/superpowers/specs/2026-12-06-ashwin-intelligence-design.md`

## Global Constraints

- Every evidence quote must equal its exact UTF-16 source substring.
- Conflicts are never resolved by upload time, source order, or diagnostic order.
- Conflicted and ambiguous evidence cannot fill a brief field.
- Identical reviewed input, options, and pack version produce identical output.
- Preserve compatibility with existing analysis and patch consumers.
- Preserve Akhil's JSON export, TXT/MD/PDF/DOCX extraction, and PDF provenance contracts and tests.
- Defer source IDs, source roles, reviewed-source eligibility, and pack-version tracking.

## Review Focus

- Two distinct values for one slot in either source order must remain unresolved.
- Repeated identical evidence must not create a conflict.
- A reply containing evidence for two open questions must remain ambiguous.
- A reply with no recognized evidence must remain unmapped and must not change readiness.
- Astral Unicode before evidence must retain correct UTF-16 offsets.

---

### Task 1: Integrate current main contracts

**Files:** `src/contract/schemas.ts`, `src/ui/exports.ts`, extraction modules and tests from current main.

**Interfaces:**
- Consumes: `Diagnostic`, `Pack`, and exact verified quotes.
- Produces: one combined contract containing extraction/provenance/JSON export plus conflict/reply mapping schemas.

- [ ] Merge `origin/main`, manually reconcile shared files, and retain both schema families.
- [ ] Run current-main extraction/export tests and existing conflict/reply tests.
- [ ] Commit the merge only after the combined contracts typecheck.

### Task 2: Canonical, polarity-aware, slot-aware conflicts

**Files:**
- Modify: `src/contract/schemas.ts`
- Modify: `src/engine/match.ts`, `src/engine/analyze.ts`
- Modify: `src/compiler/compile.ts`
- Modify: `src/patch/review.ts`
- Modify: `tests/unit/engine.test.ts`
- Modify: `tests/property/invariants.test.ts`

**Interfaces:**
- Consumes: matcher assertion polarity and rule/slot metadata.
- Produces: canonical scalar keys and unresolved conflicts without false positives from negations or additive feature lists.

- [ ] **Step 1: Write failing fixtures** for singular/plural, leading zeros, month aliases, negated alternatives, additive lists, true differences, Unicode, CRLF, and deterministic reruns.
- [ ] **Step 2: Run the focused engine/property tests and verify the new assertions fail.**
- [ ] **Step 3: Integrate conflicts into analysis, compilation, schemas, and reviewed readiness.**
- [ ] **Step 4: Run the focused tests and then the complete unit/property suite; verify all pass.**
- [ ] **Step 5: Commit `feat: block conflicted brief fields`.**

### Task 3: Conflict-aware questions, UI, and JSON export

**Files:**
- Modify: `src/contract/schemas.ts`
- Create: `src/patch/map-reply.ts`
- Modify: `src/questions/rank.ts`, `src/ui/results.ts`, `src/ui/exports.ts`, relevant CSS and tests.

**Interfaces:**
- Produces: conflict-specific question text, visible competing-claim cards, copied questions, and validated JSON conflict evidence with PDF page references.

- [ ] **Step 1: Write failing engine/export/DOM tests** for conflict question text, visible exact quotes, copied text, JSON evidence, and provenance.
- [ ] **Step 2: Implement the smallest shared conflict presentation used by all outputs.**
- [ ] **Step 3: Run focused and full suites.**

### Task 4: Ambiguity-safe reply mapping

**Files:** `src/patch/map-reply.ts`, `src/patch/apply.ts`, patch/reply tests.

- [ ] Write failing fixtures for unique, alternatives, competing values, independent answers, mixed explicit/unclear answers, acknowledgements, and residue.
- [ ] Make mapping and compiled brief agree per slot while preserving unresolved reply portions.
- [ ] Run focused and full suites.

### Task 5: Scope documentation and merge gate

**Files:** `docs/AI-USE.md`, design document, PR description.

- [ ] State the incremental scope and deferred multi-source architecture truthfully.
- [ ] Run frozen install, typecheck, tests, judging build, cleanup, security, and available E2E checks.
- [ ] Push the integrated branch and report any CI/E2E limitations without inventing results.

## Self-review

- Spec coverage: conflict records, no automatic winner, compile filtering, reply mapping outcomes, and readiness blockers are each owned by a task.
- Interface consistency: Tasks 2 and 3 consume the exact exported types/functions introduced earlier.
- Review-focus coverage: each listed failure mode has a named test in its owning task.
- Proportion: the plan fixes interfaces and observable outcomes without prescribing implementation bodies.
