# BriefReady

A local-first, evidence-first tool for turning project requests into reviewable briefs, conflict records, and prioritised clarification questions.

## Core principle

**Never guess. Only quote.**

Every settled decision must reference an exact verified quote and source location. Unsupported decisions remain **To be confirmed**. Manual brief edits remain labelled **Filled by you** and never become engine evidence.

## Implemented capabilities

- **Request analysis**: Local Web Worker + Comlink pipeline with deterministic segmentation, rule matching, quote verification, and automatic internal Website/General rule-pack selection (Website has the primary 7-decision checklist; General remains conservative).
- **Evidence Inbox**: Local extraction for `.txt`, `.md`, `.docx` (Mammoth), and text-layer `.pdf` (PDF.js), with mandatory human review before extracted text can be used and PDF page provenance tracking. Scanned/image-only PDFs are rejected without OCR.
- **Conflict & Decision Ledger**: Side-by-side competing claims with no automatic winner by upload time or source order; explicit reviewed choice recording, changing, clearing, and immutable append-only history (`DecisionRecord`).
- **Client Reply Loop & Scope Changes**: Multiple in-memory revisions (`v1`, `v2`, `v3`, ...) with Previous/Next navigation, original-source preservation, reply-to-question mapping, and ambiguity retention.
- **Readiness status**: Reports `BLOCKED` or `READY FOR REVIEW` with factual settled/total counts and named blockers (no percentages or point deltas).
- **Exports**: Copy Markdown, Download `.md`, Copy plain text, Download `.txt`, Download verified JSON (schema `1.2.0`), and native Print.

## Local development

Requirements:

- Node.js 24.x
- pnpm 12.25.1

Install dependencies and start the development server:

```sh
pnpm install --frozen-lockfile
pnpm dev
```

## Build, verification, and deployment

Run verification checks against the current working tree:

```sh
pnpm verify
pnpm test:e2e
```

Individual checks:

```sh
pnpm typecheck
pnpm test
pnpm build
node scripts/check-cleanup.mjs
pnpm check:security
```

Static deployment configuration is provided in `netlify.toml` with explicit route rewrites (`/about`, `/privacy`, `/terms`, `/help`), an explicit `404.html` fallback (`status = 404`), and Content-Security-Policy / `X-Content-Type-Options` / `frame-ancestors 'none'` headers. Serve the built `dist/` directory over HTTP rather than opening `index.html` directly.

Consult the latest local test output and CI run for verification results.

## Limitations and deferred scope

- Readiness (`READY FOR REVIEW` / `BLOCKED`) is guidance, not client approval, a cost estimate, feasibility certification, or delivery management.
- There is no backend, authentication, cloud persistence, analytics, or external AI service call; reloading clears in-memory session revisions and drafts.
- OCR for scanned PDFs, Reference-to-Build Compare & Map, voice-guided clarification, and the broader multi-source layer (source IDs, source roles, per-source reviewed-evidence eligibility, and pack-version tracking) are out of scope for this release.

## Notices

See `public/THIRD-PARTY-NOTICES.txt`, included licence files, and `docs/AI-USE.md`.
