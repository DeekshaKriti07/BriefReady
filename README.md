# BriefReady

**Never guess. Only quote.**

A local-first, evidence-first workspace that turns vague client project requests into reviewable
briefs, conflict records, and prioritised clarification questions — before work begins, not after.

[![Build](https://img.shields.io/badge/build-judging-informational)]()
[![Privacy](https://img.shields.io/badge/privacy-local--first-success)]()
[![License](https://img.shields.io/badge/license-MIT-blue)]()

> Built by **Team Ouroboros** — Deeksha Kriti K, Ashwin Kirbaa B, Akhileshkar T P — for
> CODEASTRA 2026.

---

## The problem, in one example

> *"Build a modern website quickly."*

This is the organiser's own example request. It confirms exactly one thing — a website — and
leaves everything else open: what "modern" means, what "quickly" means, how many pages, who owns
the content, what counts as done. BriefReady exists to catch exactly this gap, automatically, from
the client's own wording.

## How it works

```
Client request / file (.txt .md .docx .pdf)
        │
        ▼
Source review gate  ──  pending_review → accepted / rejected / needs_review
        │ (explicit human Accept — nothing settles a field before this)
        ▼
Deterministic Web Worker engine:  propose → verify → fill
        │   assertEvidence(): source.slice(start, end) === quote.text
        ├── Verified quote   ──► Settled field + highlighted evidence + source location
        ├── Competing claims ──► Unresolved conflict (never auto-picked) → Decision Ledger
        └── Missing / vague  ──► "To be confirmed" + a ranked client question
```

Full documentation of this architecture lives in [`ARCHITECTURE.md`](ARCHITECTURE.md).

## What's actually built and verified

- **Request analysis** — `Auto` / `Website` / `General` project-type packs; deterministic
  Web Worker engine via Comlink. Website pack covers 7 required decisions + 10 advisory slots;
  General pack is intentionally conservative (7 required, 4 advisory) to avoid false confidence
  outside its tested domain.
- **Evidence Inbox** — local extraction for `.txt`, `.md`, `.docx` (Mammoth, with
  zip-bomb/ratio guards), and text-layer `.pdf` (PDF.js, with page provenance). Extracted text
  requires explicit human review before it can support any settled field.
- **Two-way editor sync** — CodeMirror highlights for vague/fact/missing-or-conflicting spans,
  synced bidirectionally with the review cards, with slot and severity filters.
- **Conflict Resolver & Decision Ledger** — shows competing source quotations side by side, never
  pre-selects a winner, and records every resolution as append-only, traceable history.
- **Client Reply Loop** — maps replies to open questions, flags genuinely ambiguous ones instead
  of guessing, and produces immutable, diffable revisions (`v1`, `v2`, `v3`, …).
- **Readiness & completeness** — a named-blocker `BLOCKED` / `READY FOR REVIEW` gate, plus a
  separate weighted completeness percentage.
- **Exports** — Markdown, plain text, versioned JSON (`schemaVersion: "1.2.0"`), and print.
- **Versioned local persistence** — capped, corruption-tolerant `localStorage` session state;
  raw uploaded files are never persisted.

See [`PRD.md`](PRD.md) for full requirement scope, including what's deliberately **not** built
(pricing, delivery tracking, legal sign-off, cloud sync).

## Measured results (not projected)

The [December 12 baseline CI run](https://github.com/DeekshaKriti07/BriefReady/actions/runs/48945759630) recorded 496 passing unit/property tests, 6 skipped and 44 passing Chromium tests. Its 30-fixture synthetic gold set (`tests/fixtures/gold-set.json`) measured:

| Metric | Score |
|---|---|
| Vague-term precision / recall | 0.88 / 0.88 |
| Missing-decision recall | 0.9862 |
| Conflict precision / recall | 1.00 / 1.00 |
| Reply-mapping accuracy | 0.9667 |

Deterministic analysis latency scales close to linearly with input size — 6.64 ms at 1,000
characters and 200.17 ms at 100,000 characters (synthetic stress-test beyond the 50,000-character
app cap; single run of `tests/unit/benchmark.test.ts` on Windows 11 ARM64, Node 24.x; hardware-dependent). These are synthetic
test results, not a field study; no real-user usability data has been collected yet (see
[`PRD.md`](PRD.md), Section 6).

**Measured on synthetic regression fixtures; real-world accuracy has not yet been established.**

## Privacy & security model

- Local-first in-browser execution — main thread plus one Web Worker. No backend, no database, and no telemetry; the only optional network-capable features are the opt-in Live URL preview (`frame-src https: http:`) and opt-in browser speech recognition (behind explicit per-session consent).
- Strict Content-Security-Policy (`object-src 'none'`, `base-uri 'none'`, `form-action 'none'`,
  `connect-src 'self'`), enforced at build and deploy time, not just documented.
- No `innerHTML`, `eval`, or dynamic code execution on any user- or source-derived text anywhere
  in the codebase.
- Raw uploaded binary files are never written to `localStorage`.

Full detail in [`ARCHITECTURE.md`](ARCHITECTURE.md) §5 and [`SECURITY.md`](SECURITY.md).

## Getting started

Requirements: Node.js 24.x and pnpm 12.25.1.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Full verification suite:

```sh
pnpm verify              # lint + typecheck + test + judging build + cleanup + security checks
CI=true pnpm test:e2e    # Playwright (requires an unrestricted browser-launch environment)
```

Individual checks: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build:judging`,
`node scripts/check-cleanup.mjs`, `pnpm check:security`.

## Deployment

Static hosting configuration is provided in [`netlify.toml`](netlify.toml): SPA route rewrites,
an explicit 404 fallback, and the same strict CSP used in development. Serve `dist/` over HTTP —
not `file://`.

## Documentation

| Document | Covers |
|---|---|
| [`PRD.md`](PRD.md) | Problem, users, scope, requirements, measured results, roadmap |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | System design, data flow, module map, security, scalability |
| [`DESIGN-SYSTEM.md`](DESIGN-SYSTEM.md) | Color, type, shape, and motion tokens for the workspace UI |
| [`SECURITY.md`](SECURITY.md) | Security model, what's verified, what's explicitly out of scope |
| [`docs/DEMO-SCRIPT.md`](docs/DEMO-SCRIPT.md) | Walkthrough script for live demonstration |
| [`docs/LIMITATIONS.md`](docs/LIMITATIONS.md) | Known limitations, stated plainly |
| [`docs/AI-USE.md`](docs/AI-USE.md) | Canonical, dated AI-assistance change log |

## Known limitations

Stated once here; detailed in [`docs/LIMITATIONS.md`](docs/LIMITATIONS.md):

1. Deterministic rules, not generative AI — unconfigured phrasing stays unresolved rather than
   guessed.
2. The `general` pack is intentionally narrower than `website`.
3. No OCR — scanned/image-only PDFs are not supported yet.
4. Local-only persistence; no cross-device sync.
5. Readiness and completeness measure configured-decision coverage only — not legal, financial,
   or technical sign-off.

## License

[MIT](LICENSE). Third-party notices: [`public/THIRD-PARTY-NOTICES.txt`](public/THIRD-PARTY-NOTICES.txt).
