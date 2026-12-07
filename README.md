[README-resolved.md](https://github.com/user-attachments/files/35983679/README-resolved.md)
# BriefReady — selected-design website

A client-request checker and briefing workspace with a cinematic landing page, a separate Get Started page and source-backed local analysis.

The selected design replaces the old navy scanner, grey/navy theme entrypoints, obsolete marketing templates and visible build badge. The briefing editor, document imports, rule analysis, questions, replies, draft and export workflow remain part of the product.

## Requirements

- Node.js **24.x**
- pnpm **12.25.1**

The exact dependency versions and lockfile are included. No Three.js dependency or external runtime/CDN/font/tracker was added for the selected-design rebuild.

## Run locally

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the URL printed by Vite.

To build and preview the production website:

```sh
pnpm build
pnpm preview --host 0.0.0.0
```

Build output is generated in `dist/`. Use HTTP rather than opening `index.html` through `file://`; the local module worker requires a web origin.

## Routes

- `/` — automatic fullscreen particle opening and scroll-led story
- `/start` — separate Get Started entry page
- `/workspace` — request editor and briefing workflow
- `/about`, `/help`, `/privacy`, `/terms` — product information and limitations

## Briefing functionality

- Source-backed local rule analysis, diagnostics, source navigation and readiness blockers.
- Seven required decisions, including Budget; Style is advisory.
- Quote-or-Blank handling: missing or unsupported facts must not be presented as settled client decisions.
- TXT, Markdown, DOCX and PDF extraction with a reviewed Evidence Inbox.
- Editable structured draft, clarification questions, append-only client replies, decision ledger, scope changes and exports.
- Internal navigation preserves the workspace in memory. Reloading or closing the tab can lose work.

### Document extraction and PDF handling

Document extraction runs locally using the application's extraction code and bundled dependencies. PDF.js uses a locally bundled worker rather than a CDN worker. Review extracted wording before using it as the request.

PDF layout reconstruction, page provenance and JSON export behaviour must follow the current extractor, export schema and regression tests. Keep newer PDF extraction/layout/provenance changes from `main` when integrating this UI branch; replacing the visual design is not a reason to revert those changes.

Scanned or image-only documents without extractable text are not supported through OCR. Do not treat missing extracted text as an empty, successfully understood request. Warnings and extraction errors must remain visible.

### Important limits

- No authentication, backend or automatic cloud saving was added.
- Evidence Inbox review does not constitute a multi-document semantic merge or a guarantee that extraction is accurate.
- Ledger competing-claim and reply-mapping display adapters are provisional. Missing engine feeds must not be represented as confirmed absence of conflicts or inferred mappings.
- Personal draft edits do not modify source evidence or engine readiness. New analysis or replies can regenerate the draft; copy personal edits first.
- Rule packs and synthetic examples are not a validated human research corpus.

## Design and runtime boundaries

Selected palette:

- Smoked violet — `#3B354B`
- Oxblood — `#452631`
- Pear — `#DEE5B3`
- Mint — `#DAEBDF`
- Dusty pink — `#D9B2BB`
- Peach — `#EEBFA6`

Manrope is hosted locally and substitutes for unavailable General Sans. Landing artwork uses local SVG/CSS and React Spring, not Three.js. The supplied particle engine is retained with the selected palette configuration. Native cursor and reduced-motion handling are retained; the dense workspace remains static.

This is not a native-4K, performance or accessibility certification.

## Verification

Run these checks after integrating changes from another branch:

```sh
pnpm typecheck
pnpm test
pnpm build
node scripts/check-cleanup.mjs
pnpm check:security
```

The cleanup script checks literal source-import reachability, declared runtime dependency use and specified legacy artifact absence. It is not a complete unused-CSS or semantic code audit.

The security command runs scoped static/build assertions. Passing it is not a dependency advisory audit, penetration test or verification of deployed response headers.

### Browser checks

The selected-design DOM and local-worker harness is available at `/tests/manual/rebuild/index.html` on the Vite development server.

For Playwright requirements, consult `scripts/e2e-preflight.mjs` and `playwright.config.ts`, then run in an appropriately configured environment:

```sh
pnpm test:e2e
```

Local unit/build results, browser-harness results and CI Playwright results are separate checks. Test counts recorded before a merge are not results for the merged code. Rerun checks and inspect the current CI run; do not describe a failed or unexecuted browser test as passing.

Historical evidence and handoffs describe the revision on which they were produced, not necessarily the current merged tree. No full screen-reader, deployed-host security or GPU/native-4K performance certification is asserted.

## Replacing an older source checkout

Simply copying new files over an old checkout leaves deleted UI files behind. The separately supplied repo package includes `replace-repo.py` and `REPLACE-OLD-UI.md` for a reviewed, backed-up replacement.

Do not rerun a full source replacement over newer team changes or during a merge. Resolve integration changes selectively, preserve newer functional work, and include intended old-file deletions in the commit. Keep `.git`, local credentials and backup folders out of source replacement or upload operations.

## Third-party notices and AI assistance

See `public/THIRD-PARTY-NOTICES.txt` and the local font licence. React Bits Folder source and its licence are retained under `vendor-source/react-bits/`. Its licence is **MIT + Commons Clause**, not plain MIT; do not redistribute it as an independent component bundle contrary to that licence.

See `docs/AI-USE.md` for AI-assistance disclosure. No human legal/security review, real-customer validation, adoption metric or named reviewer is implied by the generated application, documentation or test fixtures.
