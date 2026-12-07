# Incremental Conflict Detection and Reply Mapping

## Intent

Extend the deterministic engine with reviewable conflicts and ambiguity-safe reply mapping without replacing the working engine or Akhil's extraction/export contracts. This PR is incremental; it does not claim the complete multi-source intelligence architecture.

## Goals

- Detect contradictory confirmed values for the same required decision.
- Preserve every competing verified quote and location in an unresolved conflict record.
- Prevent conflicted values from compiling into confirmed brief fields.
- Map reviewed client replies to unresolved questions only when the mapping is unique.
- Keep zero-match replies unmapped and multi-match replies ambiguous.
- Treat unresolved conflicts and ambiguous reply mappings as readiness blockers.
- Surface competing claims in clarification questions, the Review UI, copied question text, and JSON exports.
- Preserve current-main JSON export plus TXT/MD/PDF/DOCX extraction and PDF provenance behavior.

## Non-goals

- Probabilistic or model-based semantic inference.
- Automatically selecting a conflict winner.
- Rewriting the current rule packs, UI, worker protocol, or brief editor.
- Source IDs, source roles, per-source reviewed-evidence eligibility, or pack-version tracking. These require a separate jointly designed PR with Akhil.
- Inferring approval, cost, schedule, or scope from source ordering.

## Constraints

- Strict TypeScript and existing Zod contracts.
- Deterministic output for identical text, options, and pack version.
- Source locations use UTF-16 half-open offsets.
- Only exact verified source substrings may be evidence.
- Existing analysis and patch consumers remain compatible.

## Approaches

1. Rewrite the engine around a new evidence graph. Rejected because the existing segmentation, rules, quote verification, ranking, and Quote-or-Blank compiler already work and have strong tests.
2. Add standalone helpers without integrating them into analysis. Rejected because conflicts and ambiguous replies would not affect brief compilation or readiness.
3. Incrementally extend the existing pipeline. Chosen because it adds explicit conflict and reply-mapping results while preserving current behavior and public APIs where possible.

## Design

Conflict detection derives a canonical comparison key separate from the untouched quote. Scalar slots compare canonical values: page counts normalize singular/plural and leading zeros; deadlines normalize month aliases and optional years without using the system clock. Matcher output retains assertion polarity so rejected values do not compete with positive claims, while hedged positive alternatives remain reviewable. List-valued feature evidence is additive and is not declared contradictory solely because separate quotes contain different items.

A scalar slot with distinct positive or hedged canonical values becomes an unresolved conflict containing every competing exact quote. Source order affects display order only. Before compilation, confirmed diagnostics belonging to conflicted slots are withheld, leaving those brief fields exactly `To be confirmed`.

Reply mapping analyzes only the appended reply span. Multiple independent answers may map to separate applicable questions. Competing canonical values for one scalar slot make that slot ambiguous and unresolved, while independent unambiguous slots in the same reply may still settle. Unclear or unmapped portions remain visible and never become facts. Existing client-author and explicit content-owner declarations remain required.

Readiness remains a deterministic gate. Required unresolved fields, unread residue, unresolved conflicts, and ambiguous reply mappings contribute blockers. The percentage continues to describe settled required fields only.

## Acceptance

- Every conflict exposes at least two exact quotes with valid locations.
- Reversing source order changes display order only, never resolution state.
- A conflicted field remains `To be confirmed` with no evidence IDs.
- Every reply is `mapped`, `ambiguous`, or `unmapped`; ambiguous replies remain unresolved.
- Existing golden examples and Quote-or-Blank properties continue to pass.
- JSON export preserves conflict explanations and exact competing evidence, including PDF page provenance where applicable.
- The integrated branch merges cleanly with current main and preserves its extraction/export tests.
