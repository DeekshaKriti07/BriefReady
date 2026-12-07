<div align="center">

# BriefReady

### Never guess. Only quote.

**A local-first request checker that turns a vague client message into an evidence-backed brief, and refuses to invent anything the client did not say.**

![Node](https://img.shields.io/badge/node-24.x-3c873a) ![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6) ![Local-first](https://img.shields.io/badge/processing-local--first-0d9488) ![Runtime AI](https://img.shields.io/badge/runtime_AI-none-364e68)

**Team Ouroboros** · CodeAstra 2026 National Hackathon

</div>

---

## The problem

Freelancers and small teams receive project requests by chat or email: *"Build a modern website quickly."* The request does not say how many pages, what the site must do, who supplies the content, what "quickly" means, or what "done" looks like. The builder guesses, the client assumes something else, and the mismatch only shows up after work has started.

The hackathon brief states the rule plainly: missing details must be clarified before work begins, **not silently invented by a tool.**

## The idea: Quote-or-Blank

BriefReady treats a request like source code. It **lints** the text, then **compiles** a brief only from what the client actually wrote.

> **Every filled field must be backed by an exact quote at a verifiable position. If the source does not support a field, it stays `To be confirmed`.**

| Input | Result |
|---|---|
| `Build a modern website quickly` | **Confirmed** `website` [15, 22) |
| | **Unclear** `modern` [8, 14), the style is undefined |
| | **Unclear** `quickly` [23, 30), urgency without a date |
| | **Missing** pages, features, content owner, deadline, definition of done, budget |
| **Readiness** | **1 of 7** required decisions settled · **14%** · gate **BLOCKED** |

Each gap becomes a ranked question for the client. When the client replies, the reply is appended (never rewritten), the request is re-checked, and BriefReady shows exactly what changed: `14% → 57%`.

## Try it in 60 seconds

```bash
pnpm install --frozen-lockfile
pnpm dev                       # http://localhost:5173
```

1. Click **Try Example 1**, then **Clarify request**. You should see 9 diagnostics, `1 of 7`, `14%`, `BLOCKED`.
2. Open the **Client questions** tab. The ranking formula is shown beside every question.
3. Scroll to **Close the loop**, click **Load demo reply**, tick *Reply written by: Client*, and **Apply client reply**. You should see `4 of 7`, `57%`, and a plain-language list of what changed.

## What the build contains today

| Capability | Status | Notes |
|---|---|---|
| Paste a request; original text stays unchanged | ✅ Implemented | 20,000 UTF-16 character limit |
| Confirmed / Unclear / Missing with exact quote and position | ✅ Implemented | Every quote is re-verified against the source before display |
| Vague-term lexicon, hedge and negation guards | ✅ Implemented | Hedged or negated wording is never Confirmed |
| "Not understood" safety net (`BR-000`) | ✅ Implemented | READY stays blocked until each span is read by a person |
| Editable brief and checklist from confirmed details only | ✅ Implemented | Manual edits are labelled "Filled by you" |
| Ranked client questions with a visible formula | ✅ Implemented | `Priority = 10×S + 3×T + 2×D`; copy as chat, Markdown or plain text |
| Append-only client reply loop with a change explanation | ✅ Implemented | Requires an explicit "written by client" declaration |
| Website and General rule packs | 🟡 Draft | Narrow coverage by design; see [Known issues](docs/KNOWN-ISSUES.md) |
| Conflict detection for competing values (5 vs 8 pages) | ⛔ Not yet | First match currently wins; the top fix on the [roadmap](docs/ROADMAP.md) |
| Evidence Inbox (PDF, DOCX, OCR import) | ⛔ Not in judged build | Source retained in the opt-in studio build only |
| Decision ledger, reply-to-question mapping, file export | ⛔ Not yet | Copy only today |

The full requirement-by-requirement status lives in the [PRD](docs/PRD.md).

## How it works

```mermaid
flowchart LR
  U[User pastes request] --> UI[CodeMirror editor]
  UI -->|typed message| W
  subgraph W[Web Worker, runs on your device]
    S[Segment and tokenise] --> M[Match rule packs]
    M --> G[Guard: hedges, negations]
    G --> R[Residue: BR-000 human read]
    R --> V[Quote verifier]
    V --> C[Brief compiler]
    V --> Q[Question ranker]
    V --> Gate[Readiness gate]
  end
  P[(JSON rule packs)] --> M
  C --> O[Editable brief]
  Q --> O
  Gate --> O
  O --> UI
```

No server, no API key, no runtime AI model. The same text, options and rule-pack version always produce the same analysis. See [Architecture](docs/ARCHITECTURE.md).

## Project layout

```
src/
  contract/      Zod schemas: the invariants every result must satisfy
  engine/        segment → match → guard → verify (analyze.ts is the entry point)
  compiler/      builds the brief from verified evidence only
  questions/     ranks clarification questions
  patch/         client-reply loop: re-check, diff, explain
  worker-bridge/ Comlink client, input limits, watchdog
  ui/            core judging interface
  studio/        optional experimental modules (excluded from the judged build)
packs/           website.json, general.json (rules are data, not code)
tests/           unit, property, e2e
docs/            product, architecture, design, testing, decisions
```

## Commands

| Task | Command |
|---|---|
| Develop | `pnpm dev` |
| Typecheck (also `pnpm lint`) | `pnpm typecheck` |
| Judging-scope tests | `pnpm test:core` |
| Optional studio tests | `pnpm test:studio` |
| Judging build to `dist/` | `pnpm build:judging` |
| Preview the build | `pnpm preview` (serve over HTTP, not `file://`) |
| Browser E2E | `pnpm test:e2e:judging` |

Requires **Node 24.x** and **pnpm 12.25.1**. The app must be served over HTTP; it hosts at a domain root.

## Quality and verification

Status as verified on **2026-12-06**. Anything not listed was not verified.

| Check | Result |
|---|---|
| Typecheck | Pass |
| Core unit and property tests | **90 / 90 pass** (16 files) |
| Judged artifact size | 545,870 B JavaScript · 33,456 B CSS |
| Browser acceptance on the shipped build | 9 diagnostics, `1/7`, `14%`, `BLOCKED`; reply loop `14% → 57%` |
| Safety probes | 0 / 19 false confirmations on hedged, negated or undecided phrasing; 0 quote-position violations (including emoji); HTML and instruction-injection payloads rendered inert |
| Privacy probes | Across analysis, copy and the reply loop: 8 requests, all same-origin; no cookies, `localStorage`, `sessionStorage`, IndexedDB, Cache API or service workers |
| Rule coverage | **Limited:** 12 / 48 independent paraphrases recognised. Rules are draft and narrow by design |
| Playwright E2E suite | Not executed by the team (needs an authorised browser endpoint) |
| Evaluation corpus | 0 items. No real-world precision or recall is claimed |

Details, method and caveats: [Testing](docs/TESTING.md) and [Known issues](docs/KNOWN-ISSUES.md).

## Privacy and security

- Processing is local. The page makes no network requests beyond loading its own assets, and nothing is stored.
- Strict Content Security Policy (`default-src 'self'`, no inline scripts, no frames, no external hosts).
- User text is rendered as text, never as HTML. Input is capped at 20,000 characters; a main-thread watchdog restarts a stalled worker after 5 seconds.
- Do not paste confidential client data into any demo deployment.

See [`docs/SECURITY-POSTURE.md`](docs/SECURITY-POSTURE.md) and [`SECURITY.md`](SECURITY.md).

## Documentation

| Document | Read it for |
|---|---|
| [Product requirements](docs/PRD.md) | Goals, users, requirements, acceptance criteria, status |
| [Architecture](docs/ARCHITECTURE.md) | Modules, data flow, invariants, build targets |
| [Design system](docs/DESIGN-SYSTEM.md) | Tokens, type, components, accessibility rules |
| [Rule packs guide](docs/RULE-PACKS.md) | How to extend recognition safely |
| [Testing](docs/TESTING.md) | What each test proves and does not prove |
| [Known issues](docs/KNOWN-ISSUES.md) | Independent audit findings and fixes |
| [Roadmap](docs/ROADMAP.md) | What is next, in priority order |
| [Decision records](docs/adr/README.md) | Why the system is built this way |
| [Demo script](docs/DEMO-SCRIPT.md) | A three-minute walkthrough |
| [AGENTS.md](AGENTS.md) | Instructions for AI coding agents |
| [Contributing](CONTRIBUTING.md) | Workflow and review rules |

## Team Ouroboros

Sri Shakthi Institute of Engineering and Technology · Computer Science and Engineering · 2nd year

| Member | Planned role (Round 1 submission) |
|---|---|
| Deeksha Kriti K, team leader | Rules and evidence |
| Ashwin Kirbaa B | Engine and builder |
| Akhileshkar T P | Interface and delivery |

An ouroboros is a snake eating its own tail: a loop that closes. The product is built the same way (check, ask, reply, check again) and so is the team, which reviews each other's work in a ring. Actual contributions are recorded from the repository history.

## AI assistance

Significant AI assistance was used to draft and implement parts of this project. It is disclosed in [`docs/AI-USE.md`](docs/AI-USE.md). Every product decision, including the Quote-or-Blank rule, is the team's responsibility and is enforced by tests, not by trust.

## Licence

No licence file has been added yet. Until one is chosen, all rights are reserved by the authors. Third-party licences are inventoried in [`docs/LICENSES.md`](docs/LICENSES.md); fonts are SIL Open Font Licence (see `public/fonts/`).
