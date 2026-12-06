# Ashwin Intelligence Layer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add deterministic conflict detection and ambiguity-safe client-reply mapping to the existing evidence-first engine.

**Architecture:** Extend the Zod result contracts with conflict and reply-mapping records. Keep detection in focused engine modules, then integrate their outputs into analysis, compilation, patching, and readiness without changing the rule matcher.

**Tech Stack:** Strict TypeScript, Zod 4, Vitest 5, fast-check 4.

**Spec:** `docs/superpowers/specs/2026-12-06-ashwin-intelligence-design.md`

## Global Constraints

- Every evidence quote must equal its exact UTF-16 source substring.
- Conflicts are never resolved by upload time, source order, or diagnostic order.
- Conflicted and ambiguous evidence cannot fill a brief field.
- Identical reviewed input, options, and pack version produce identical output.
- Preserve compatibility with existing analysis and patch consumers.

## Review Focus

- Two distinct values for one slot in either source order must remain unresolved.
- Repeated identical evidence must not create a conflict.
- A reply containing evidence for two open questions must remain ambiguous.
- A reply with no recognized evidence must remain unmapped and must not change readiness.
- Astral Unicode before evidence must retain correct UTF-16 offsets.

---

### Task 1: Conflict contracts and detector

**Files:**
- Modify: `src/contract/schemas.ts`
- Create: `src/engine/conflicts.ts`
- Create: `tests/unit/conflicts.test.ts`

**Interfaces:**
- Consumes: `Diagnostic`, `Pack`, and exact verified quotes.
- Produces: `Conflict`, `ConflictSchema`, and `detectConflicts(pack: Pack, diagnostics: Diagnostic[]): Conflict[]`.

- [ ] **Step 1: Write failing conflict tests** covering distinct values, reverse order, duplicate identical evidence, advisory slots, and UTF-16 offsets.
- [ ] **Step 2: Run `node node_modules/vitest/vitest.mjs run --configLoader runner tests/unit/conflicts.test.ts` and verify failure because the module/contracts do not exist.**
- [ ] **Step 3: Implement the strict conflict contract and deterministic detector.**
- [ ] **Step 4: Re-run the focused test and verify it passes.**
- [ ] **Step 5: Commit `feat: detect unresolved evidence conflicts`.**

### Task 2: Analysis, compilation, and readiness integration

**Files:**
- Modify: `src/contract/schemas.ts`
- Modify: `src/engine/analyze.ts`
- Modify: `src/compiler/compile.ts`
- Modify: `src/patch/review.ts`
- Modify: `tests/unit/engine.test.ts`
- Modify: `tests/property/invariants.test.ts`

**Interfaces:**
- Consumes: `detectConflicts` and `Conflict[]` from Task 1.
- Produces: `Analysis.conflicts`; conflicted-slot filtering before `compile`; conflict blocker IDs.

- [ ] **Step 1: Write failing integration tests** proving both source orders stay blocked, conflicted fields are blank, exact quotes survive, and existing zero-invention properties include conflicts.
- [ ] **Step 2: Run the focused engine/property tests and verify the new assertions fail.**
- [ ] **Step 3: Integrate conflicts into analysis, compilation, schemas, and reviewed readiness.**
- [ ] **Step 4: Run the focused tests and then the complete unit/property suite; verify all pass.**
- [ ] **Step 5: Commit `feat: block conflicted brief fields`.**

### Task 3: Ambiguity-safe reply mapping

**Files:**
- Modify: `src/contract/schemas.ts`
- Create: `src/patch/map-reply.ts`
- Modify: `src/patch/apply.ts`
- Modify: `tests/unit/patch.test.ts`
- Create: `tests/unit/reply-mapping.test.ts`

**Interfaces:**
- Consumes: the pre-reply `Analysis.questions`, post-reply verified diagnostics, and appended reply start offset.
- Produces: `ReplyMapping`, `ReplyMappingSchema`, `mapReply(before: Analysis, after: Analysis, replyStart: number): ReplyMapping`, and `PatchOutput.replyMapping`.

- [ ] **Step 1: Write failing tests** for unique, ambiguous, unmapped, duplicate-same-slot, and Unicode-offset replies.
- [ ] **Step 2: Run focused reply/patch tests and verify failure because mapping is absent.**
- [ ] **Step 3: Implement deterministic mapping and expose it from `applyPatch`; ambiguous/unmapped replies must not promote fields.**
- [ ] **Step 4: Run focused tests, typecheck, and the full suite; verify all pass.**
- [ ] **Step 5: Commit `feat: map client replies without guessing`.**

## Self-review

- Spec coverage: conflict records, no automatic winner, compile filtering, reply mapping outcomes, and readiness blockers are each owned by a task.
- Interface consistency: Tasks 2 and 3 consume the exact exported types/functions introduced earlier.
- Review-focus coverage: each listed failure mode has a named test in its owning task.
- Proportion: the plan fixes interfaces and observable outcomes without prescribing implementation bodies.
