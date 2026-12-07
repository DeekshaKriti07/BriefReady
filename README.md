# BriefReady — selected-design website

Cinematic landing → separate Get Started page → functional client-request briefing workspace. Selected six-colour palette, local particle opening, scroll-led story and static dense workspace. The old navy scanner, renderer/data, grey/navy theme entrypoints, old marketing templates and build-identity module are removed, not hidden.

## Run locally

Requires Node.js **24.x** and pnpm **12.25.1** (see package.json).
# BriefReady

An evidence-first interface for turning project requests into reviewable briefs and clarification questions.

## Core principle

**Never guess. Only quote.**

Supported details should have an exact source quote and location. Unsupported details remain **To be confirmed**. Manual edits must stay distinguishable from verified source evidence.

## Local development

Requirements:

- Node.js 24.x
- pnpm 12.25.1

Install dependencies and start the development server:

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Production:
Open the local URL printed in the terminal.

## Build and preview

```sh
pnpm build
pnpm preview --host 0.0.0.0
```

Use the URL Vite prints. Serve over HTTP, not file://; the local module worker requires an origin. Build output is generated into dist/ and is not committed in this source package.

Routes: `/`, `/start`, `/workspace`, `/about`, `/help`, `/privacy`, `/terms`.

## Replacing an older repo

**Do not just extract this source over your old repo:** that leaves files which this edition removed. The enclosing ZIP includes REPLACE-OLD-UI.md and replace-repo.py. The helper previews a full source replacement by default; its explicit --apply mode backs up the repo's working files, then synchronises this source while preserving .git, local environment files, IDE settings and node_modules. Review the dry run and your Git diff before committing. No push or deployment is automatic.

## Preserved functionality

- Source-backed rule analysis, editor/source navigation, readiness blockers and Quote-or-Blank handling.
- Seven required decisions including Budget; Style remains optional.
- TXT/MD/DOCX/PDF extraction, reviewed Evidence Inbox, editable structured draft, questions, replies, ledger, scope changes and exports.
- Separate entry and workspace; route navigation preserves workspace state in memory.
- No authentication or backend added. Reloading/closing the tab can lose work. No OCR, cloud saving or multi-source semantic merge is claimed.
- Ledger competing-claim and reply-mapping display adapters are provisional: the current engine transport does not supply the complete live feeds. Missing feeds must not be represented as confirmed absence of conflicts or inferred mappings.
- Personal draft edits do not change source evidence or engine readiness. New analysis/replies regenerate draft content; copy personal edits first.

## Design/runtime boundaries
Serve the website over HTTP rather than opening `index.html` directly.

## Interface scope

The project includes interface work for:

- Request editing and source review
- Findings, filters and quote navigation
- Prioritised clarification questions and readiness
- Editable briefs and checklists
- Evidence Inbox and extraction review
- Conflict review and the Decision Ledger
- Client replies and scope-change review
- Reference comparison and voice-answer screens

Some screens may contain explicitly labelled examples or unavailable integration states. A visible interface is not proof that its underlying processing is connected.

Palette: #3B354B, #452631, #DEE5B3, #DAEBDF, #D9B2BB, #EEBFA6. Manrope is locally hosted; it is a substitute for unavailable General Sans. Landing artwork uses local SVG/CSS/React Spring, not Three.js. The supplied particle engine is retained with selected palette configuration. Reduced-motion handling and native cursor are retained. This is not a native-4K or accessibility certification.

No new dependencies were installed during this cleanup. Existing package pins and pnpm lockfile are included. No external runtime/CDN/font/tracker was added. Consult public/THIRD-PARTY-NOTICES.txt and vendor-source/react-bits/LICENSE.md; the Folder source licence is MIT + Commons Clause, not plain MIT.

## Checks
Run the checks against the current working tree:

```sh
pnpm typecheck
pnpm test
pnpm build
node scripts/check-cleanup.mjs
pnpm check:security
```

Latest local results are in evidence/ and REBUILD-HANDOFF.md. Static security assertions are not a penetration test. The browser harness is `/tests/manual/rebuild/index.html` on the Vite development server. Playwright files are included; a complete Playwright run was not performed in Arena and is not claimed. Follow scripts/e2e-preflight.mjs for its browser requirements. Remote CI has not been run here.

See docs/AI-USE.md for assistance disclosure. Rule packs and synthetic fixtures are not a validated human research corpus. The original checkout was left intact; no remote push or deployment was performed.
Browser tests:

```sh
pnpm test:e2e
```

Browser tests require the environment described in the repository's Playwright configuration and preflight script.

Consult the latest test output and CI run for results. This README does not claim that all checks currently pass.

## Limitations

Readiness is guidance, not client approval, a cost estimate or a delivery guarantee.

Review extracted text and generated output before using them. Do not assume work is saved across reloads; copy or export important material before leaving.

## Notices

See `public/THIRD-PARTY-NOTICES.txt`, included licence files and `docs/AI-USE.md`.

## Documentation status

This is a temporary overview. Detailed feature status and verification results will be updated after integration and review.
