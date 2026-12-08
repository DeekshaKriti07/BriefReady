# BriefReady

A local-first, evidence-first workspace for turning messy client project requests into reviewable briefs, conflict records, and prioritised clarification questions.

## Problem & Persona

- **Who it serves:** Freelancers, consultants, and small digital agencies turning unstructured client emails, notes, `.docx` proposals, and `.pdf` specs into actionable scope briefs.
- **Problem:** Guessing missing requirements or overlooking contradictory client statements (`5 pages` vs `8 pages`, `₹50k` vs `₹80k`) leads to rework, scope creep, and disputed deliverables.

## Core Trust Architecture

**Never guess. Only quote.**

```text
Client Input / File (.txt, .md, .docx, .pdf)
        │
        ▼
[Source Eligibility Guard]  ── pending_review / rejected / needs_review (cannot settle fields)
        │ (explicit Accept)
        ▼
[Web Worker Engine: propose -> verify -> fill]
        │  assertEvidence(): source.text.slice(start, end) === quote.text
        ├── Verified Quote ──► Settled Brief Field + Diagnostic Highlight + Source Location
        ├── Competing Claims ► Unresolved Conflict (no preselection) ──► Conflict Ledger (DecisionRecord)
        └── Missing / Vague ─► "To be confirmed" + Prioritised Clarification Questions
```

- **Quote-or-Blank:** Every settled field must pass `assertEvidence()` (`source.text.slice(start, end) === quote.text`). Unsupported fields stay `To be confirmed`.
- **Manual edits stay distinct:** User-edited fields are labelled `Filled by you` and never become engine evidence.
- **No silent conflict winners:** Conflicts start unselected regardless of upload order or timestamps, and record append-only `DecisionRecord` history (`sourceId`, `rationale`, `decidedBy`, `timestamp`).

## Verified Capabilities

- **Request Analysis (`Auto / Website / General`):** Deterministic Web Worker + Comlink pipeline with automatic or explicit project-type selection (`website` pack: 7 required decisions + 9 advisory slots; `general` pack: conservative 3-decision scope).
- **Evidence Inbox:** Local extraction for `.txt`, `.md`, `.docx` (Mammoth with ZIP-bomb/ratio guards), and text-layer `.pdf` (PDF.js with page provenance). Extracted text starts as `pending_review` until explicitly accepted; `Reject` and `Re-review` controls are built in.
- **Two-Way Editor Sync & Filtering:** CodeMirror highlights (`BR-201` vague, `BR-101` fact, `BR-302` missing/conflict) sync two-way with Review cards, plus slot and severity filters.
- **Guided Demo:** **Load guided demo** populates the real editor/worker pipeline and displays an explicit `Synthetic demo — not client evidence.` banner.
- **Client Reply Loop & Scope Changes:** Multiple immutable revisions (`v1`, `v2`, `v3`, …) with Previous/Next navigation, semantic diffs, and `needs_choice` disambiguation for ambiguous replies.
- **Readiness & Completeness:** Reports `BLOCKED` or `READY FOR REVIEW` with named blockers, plus a separate weighted `completenessScore` (`Math.round((verifiedRequiredWeight / totalRequiredWeight) * 100)`).
- **Versioned Local Persistence:** Saves non-binary session state in `localStorage` (`briefready:session:v1`, capped at `50,000` UTF-16 code units) with corruption fallback and **Clear saved data**.
- **Exports:** Copy/Download Markdown (`.md`), Copy/Download plain text (`.txt`), Download verified JSON (`schemaVersion: "1.2.0"`), and Print.

## Evaluation & Benchmarks

> **Synthetic Accuracy Notice:** Measured on synthetic regression fixtures; real-world accuracy has not yet been established.

Measured against the synthetic datasets (`tests/unit/gold-set.test.ts` + `tests/unit/semantic-paraphrases.test.ts`):

| Metric | Measured Score |
| --- | --- |
| Vague-term precision | `0.88` |
| Vague-term recall | `0.88` |
| Missing-decision recall | `1.00` |
| Conflict precision / recall | `1.00` / `1.00` |
| Reply-mapping accuracy | `0.9667` |

Measured deterministic analysis latency (`tests/unit/benchmark.test.ts`, Vitest / Node):

| Input Size (UTF-16 units) | Elapsed Time |
| --- | --- |
| `1,000` | `7.10 ms` |
| `10,000` | `34.32 ms` |
| `50,000` | `230.99 ms` |
| `100,000` | `346.65 ms` |

Production build (`pnpm build:judging`) bundle split with lazy-loaded extractors:
- `index.js`: `251.37 kB` (`83.51 kB` gzip)
- `worker.js`: `154.89 kB`
- `docx` chunk (lazy): `300.42 kB`
- `pdf` chunk (lazy): `519.10 kB`

## Privacy Model

- 100% local in-browser execution (main thread + Web Worker).
- Zero telemetry, zero analytics, zero backend APIs, and zero external LLM calls.
- Accepted session state is stored **unencrypted** in `localStorage` (`briefready:session:v1`, capped at `50,000` UTF-16 code units) in the user's browser profile until **Clear saved data** is clicked.
- Raw uploaded binary files are never persisted to `localStorage`.
- Multi-user collaboration, accounts, cross-device sync, and team sharing are future architecture, not current functionality.

## Local Setup & Verification

Requirements: Node.js 24.x and pnpm 12.25.1.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Run the full verification suite:

```sh
pnpm verify
CI=true pnpm test:e2e
```

Individual checks:

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build:judging
node scripts/check-cleanup.mjs
pnpm check:security
```

## Deployment

Static deployment configuration is provided in [`netlify.toml`](netlify.toml) with SPA/page route rewrites (`/about`, `/privacy`, `/terms`, `/help`), an explicit `404.html` fallback (`status = 404`), and strict CSP (`frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`). Serve `dist/` over HTTP rather than `file://`.

## Documentation & Notices

- Demo script: [`docs/DEMO-SCRIPT.md`](docs/DEMO-SCRIPT.md)
- Known limitations: [`docs/LIMITATIONS.md`](docs/LIMITATIONS.md)
- License: [`LICENSE`](LICENSE) (MIT)
- Third-party notices & AI use: `public/THIRD-PARTY-NOTICES.txt`, `docs/AI-USE.md`
