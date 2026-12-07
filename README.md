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

Open the local URL printed in the terminal.

## Build and preview

```sh
pnpm build
pnpm preview --host 0.0.0.0
```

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

## Verification

Run the checks against the current working tree:

```sh
pnpm typecheck
pnpm test
pnpm build
node scripts/check-cleanup.mjs
pnpm check:security
```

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
