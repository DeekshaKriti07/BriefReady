# Ashwin Intelligence Layer Extension

## Intent

Complete Ashwin's deterministic intelligence-layer responsibilities without replacing the working engine. The extension must preserve the core promise: no field is filled without an exact verified quote and source location, and no conflict is resolved by source order.

## Goals

- Detect contradictory confirmed values for the same required decision.
- Preserve every competing verified quote and location in an unresolved conflict record.
- Prevent conflicted values from compiling into confirmed brief fields.
- Map reviewed client replies to unresolved questions only when the mapping is unique.
- Keep zero-match replies unmapped and multi-match replies ambiguous.
- Treat unresolved conflicts and ambiguous reply mappings as readiness blockers.

## Non-goals

- Probabilistic or model-based semantic inference.
- Automatically selecting a conflict winner.
- Rewriting the current rule packs, UI, worker protocol, or brief editor.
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

Conflict detection groups verified `ok` diagnostics by required slot and normalized value. A slot with more than one distinct value becomes an unresolved conflict containing all competing evidence. The group order is stable by source position, but order never selects a winner. Before compilation, confirmed diagnostics belonging to conflicted slots are withheld, leaving those brief fields exactly `To be confirmed`.

Reply mapping analyzes only the appended reply span. Each reply diagnostic is matched against the currently unresolved question slots. Exactly one matching slot yields `mapped`; more than one yields `ambiguous`; no matching slot yields `unmapped`. Ambiguous and unmapped replies do not settle fields. Existing client-author and explicit content-owner declarations remain required.

Readiness remains a deterministic gate. Required unresolved fields, unread residue, unresolved conflicts, and ambiguous reply mappings contribute blockers. The percentage continues to describe settled required fields only.

## Acceptance

- Every conflict exposes at least two exact quotes with valid locations.
- Reversing source order changes display order only, never resolution state.
- A conflicted field remains `To be confirmed` with no evidence IDs.
- Every reply is `mapped`, `ambiguous`, or `unmapped`; ambiguous replies remain unresolved.
- Existing golden examples and Quote-or-Blank properties continue to pass.
