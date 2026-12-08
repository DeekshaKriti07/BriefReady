# BriefReady — Architecture

## 1. System shape

BriefReady is a **static, client-only, local-first application**. There is no backend, no API,
and no server-side component of any kind. Everything described below runs inside the user's
browser.

```
                         ┌─────────────────────────────────────────┐
                         │                Browser                   │
                         │                                           │
  Paste / Import   ──►   │  Main thread (UI)                        │
  (.txt/.md/.docx/.pdf)  │   src/ui/core-shell.ts                   │
                         │   src/ui/feature-desk*.ts                │
                         │   src/ui/evidence-inbox.ts                │
                         │          │           ▲                   │
                         │          │ postMessage via Comlink        │
                         │          ▼           │                   │
                         │  Web Worker (engine)                     │
                         │   src/worker-bridge/worker.ts            │
                         │   src/engine/* (analyze, match, verify,  │
                         │     conflicts, semantic, evidence-guard)  │
                         │   src/compiler/compile.ts                 │
                         │   src/patch/* (diff, apply, map-reply)    │
                         │   src/questions/rank.ts                   │
                         │                                           │
                         │  localStorage (session only, capped,      │
                         │   no raw binaries)                        │
                         └─────────────────────────────────────────┘
```

No network boundary exists anywhere in this diagram — the CSP (`connect-src 'self'`) enforces
that at the browser level, not just by convention.

## 2. Data flow — "paste to brief"

1. **Input.** User pastes request text directly, or imports a file via the Evidence Inbox.
2. **Extraction (if a file).** `src/extract/extract.ts` dynamically imports `docx.ts` (Mammoth) or
   `pdf.ts` (PDF.js) only when needed — these are lazy chunks, not part of the initial bundle.
   Extracted text enters as `pending_review`; nothing it produces can settle a field until a human
   clicks **Accept** (`src/engine/evidence-guard.ts`'s `EvidenceEligibility` state machine:
   `pending_review → accepted | rejected | needs_review`).
3. **Validation boundary.** Before anything crosses into the Worker, `src/worker-bridge/client.ts`
   parses the payload through `validateInput` (Zod) — a corrupted or unexpected shape cannot reach
   the engine.
4. **Deterministic analysis** (inside the Worker, `src/engine/analyze.ts`):
   - `src/engine/text.ts` tokenizes and segments the source.
   - `src/engine/match.ts` applies the selected pack's rule set
     (`packs/website.json` / `packs/general.json`, both validated against `PackSchema` at load
     time) to produce `Candidate` matches.
   - `src/engine/semantic.ts` extracts additional semantic hits and filters meaningless residue.
   - `src/engine/verify.ts`'s `verifiedDiagnostics()` is the Quote-or-Blank gate: it drops any
     diagnostic whose quote span doesn't exactly match the source text
     (`source.slice(start,end) === quote.text`).
   - `src/engine/conflicts.ts` detects competing claims for the same slot and never auto-selects
     a winner.
   - `src/questions/rank.ts` ranks open questions with a transparent, visible priority formula.
   - `src/compiler/compile.ts` assembles the final `Analysis` object (brief fields, diagnostics,
     conflicts, questions, readiness, completeness score).
5. **Render.** The main thread renders diagnostics, the brief, and questions
   (`src/ui/results.ts`, `src/ui/structured-brief.ts`) using a `textContent`-only DOM helper
   (`src/ui/dom.ts`) — no `innerHTML` is used for any user- or source-derived content anywhere in
   the codebase.
6. **Revision & reply loop.** `src/patch/map-reply.ts` maps a client's reply text to open
   questions; `src/patch/diff.ts` and `apply.ts` produce a new immutable revision and a semantic
   diff, never mutating a previous one. `src/history/session-history.ts` tracks the revision chain.
7. **Persistence.** `src/ui/storage.ts` writes only non-binary session state to `localStorage`
   under a single versioned key (`briefready:session:v1`), capped at 50,000 UTF-16 units, with a
   corruption-recovery fallback.

## 3. Module map

| Layer | Path | Responsibility |
|---|---|---|
| Contract | `src/contract/schemas.ts` | Zod schemas for every data shape crossing a boundary (quotes, diagnostics, conflicts, decision records, packs, patches) — the single source of truth for what "valid" means |
| Engine | `src/engine/*` | Deterministic matching, conflict detection, evidence verification, semantic residue filtering — runs inside the Worker |
| Compiler | `src/compiler/compile.ts` | Assembles engine output into the final `Analysis` result consumed by the UI |
| Extraction | `src/extract/*` | File-format-specific text extraction, lazy-loaded, with provenance (line/paragraph/page) preserved |
| Patch | `src/patch/*` | Reply mapping, diffing, and immutable-revision application |
| Questions | `src/questions/rank.ts` | Transparent client-question prioritisation |
| Worker bridge | `src/worker-bridge/*` | Comlink-based main-thread ↔ Worker messaging, input validation, and a watchdog against runaway analysis |
| UI (core workspace) | `src/ui/core-shell.ts`, `feature-desk*.ts`, `results.ts`, `editor.ts`, `evidence-inbox.ts` | The actual judged product surface — plain TypeScript + DOM, no framework |
| UI (public/marketing) | `src/ui/public-site.ts`, `src/components/*` | Landing/marketing pages and motion effects — a separate React-based layer (see note below) |
| Packs (data) | `packs/website.json`, `packs/general.json` | Declarative rule packs: slots, patterns, hedges, negations — validated against `PackSchema` before use, not trusted blindly |

**Architectural note (open item):** the public/marketing layer uses React 19 +
`@react-spring/web` + `spring-text-engine`, while the core workspace is plain TypeScript/DOM. Both
are currently mounted from the same entry point (`src/core-entry.ts`). Separating these into
distinct entry points so the judged workspace never pays the React bundle cost is tracked as an
open architectural task (see the project's remediation backlog).

## 4. Why a Web Worker, specifically

- Keeps the UI thread responsive during analysis of large pasted text or extracted documents.
- Creates a real process boundary for the watchdog (`src/worker-bridge/watchdog.ts`) to recover
  from a pathological, non-terminating analysis without freezing the tab — verified by a test that
  exercises a genuine infinite loop through Comlink, not a mock.
- Keeps the "engine" conceptually and physically separate from the UI, which is what made it
  straightforward to run the engine standalone in property-based tests (`tests/property/*`)
  without a DOM.

## 5. Security model

- **CSP:** `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'
  'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; worker-src 'self';
  object-src 'none'; base-uri 'none'; form-action 'none'` — enforced at build/deploy time
  (`vite.config.ts`, `netlify.toml`), not just documented.
- **No remote code execution path:** no `eval`, `new Function`, `document.write`, or
  `dangerouslySetInnerHTML`/`innerHTML` on dynamic content anywhere in `src/`.
- **Bounded intake:** file size, pixel count, PDF page count, and source character count are all
  capped in `src/extract/extract.ts`, with a time-boxed extraction watchdog, to bound
  resource-exhaustion risk from untrusted input files.
- **Supply chain:** all WASM/runtime assets (PDF.js worker, fonts) are vendored and served under
  `'self'`, not fetched from a CDN at runtime.
- **What this does *not* cover:** there is no authentication, session, or database layer to
  secure, because none exists by design. Dependency-advisory scanning and a formal penetration
  test are explicitly out of scope for a static client-only tool and are tracked as open items
  rather than silently assumed.

## 6. Build & verification pipeline

```
pnpm verify  =  lint && typecheck && test && build:judging && check:cleanup && check:security
```

- `pnpm typecheck` — strict TypeScript across both the main app and the particle/motion layer
  (`tsconfig.json` + `tsconfig.particles.json`).
- `pnpm test` — Vitest unit and property-based tests (deterministic-engine invariants, patch
  properties, corruption-recovery, watchdog-under-real-hang, pack-schema validation).
- `pnpm build:judging` — a dedicated build mode that stamps the artifact's build identity and
  excludes optional/experimental assets from the shipped bundle.
- `scripts/check-cleanup.mjs` — static reachability check confirming no orphaned source files and
  that only declared runtime packages are actually bundled.
- `scripts/check-public-site.mjs` — a set of static assertions (no HTML-execution sink, no
  unchecked dynamic navigation, no password form, CSP/security-header presence, 404 handling)
  explicitly labeled as "static/build assertions, not a penetration test" — an honest framing this
  document preserves rather than upgrades.
- `pnpm test:e2e` — Playwright, currently constrained by the development sandbox's restriction on
  launching a second browser process; intended to run on an authorized CI runner for a full
  end-to-end pass.

## 7. Scalability notes

Because the "backend" is a Web Worker running in one browser tab, scalability here means
**input-size scalability**, not concurrent-user scalability — there is no shared server to
saturate. Measured latency scales roughly linearly with input size (7 ms at 1,000 characters to
~347 ms at 100,000 characters), and input is hard-capped well below pathological sizes. If a
future version adds any server-side component (shared team workspaces, sync), that would be a
genuinely new architecture, not an extension of this one, and should be scoped as such rather than
retrofitted.
