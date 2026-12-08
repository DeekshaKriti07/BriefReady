# BriefReady — Product Requirements Document

**Team:** Ouroboros · **Status:** Round 2 build (local-first, no backend) · **Owner:** Deeksha Kriti K (Rules & Evidence), Ashwin Kirbaa B (Engine & Builder), Akhileshkar T P (Interface & Delivery)

## 1. Problem Statement

Freelancers, consultants, and small digital agencies receive project requests through unstructured
channels — chat threads, emails, scattered notes, client-supplied `.docx`/`.pdf` files. Critical
decisions are routinely left unstated: page counts, required features, content ownership,
deadlines, budget, and the definition of "done." Builders fill these gaps with assumptions; clients
assume their own wording was sufficient. The gap surfaces only after work has begun, producing
rework, scope disputes, and damaged client relationships.

The organiser's own Round 1 example — *"Build a modern website quickly"* — illustrates the failure
mode precisely: it confirms a deliverable (website) while leaving style ("modern"), timing
("quickly"), and five structural decisions entirely unaddressed.

## 2. Target Users

| Tier | Who | Need |
|---|---|---|
| Primary | Freelancers | Fast, reliable extraction of what a request actually commits to, and a ranked list of what to ask before starting |
| Secondary | Small agencies/teams | Shared, auditable record of decisions and unresolved conflicts across teammates |
| Indirect | Clients | Specific, low-friction questions grounded in their own wording, not generic intake forms |

**Setting of use:** the intake step between receiving a request and starting billable work —
not project management, pricing, or delivery tracking.

## 3. Core Product Principle — Quote-or-Blank

> **Never guess. Only quote.**

Every field the system fills must be backed by a verified quotation from reviewed source text,
with an exact character offset (`source.slice(start, end) === quote.text`). If no supporting
wording exists, the field stays **"To be confirmed"** rather than being inferred. This is enforced
at the type level (`src/contract/schemas.ts`) and re-checked at render time
(`src/engine/verify.ts`), not merely asserted in documentation.

## 4. Scope

### 4.1 In scope (built and verified)
- **Request intake & classification.** Paste a request; the system splits it into Confirmed,
  Unclear, Missing, and Conflicting items against a selected project-type pack (`Website` or
  `General`), or auto-selects a pack from content signals.
- **Evidence Inbox.** Local, in-browser extraction of `.txt`, `.md`, `.docx` (Mammoth, with
  zip-bomb/ratio guards), and text-layer `.pdf` (PDF.js, with page provenance). Extracted text
  enters as `pending_review` and requires an explicit human Accept before it can settle any field.
- **Conflict Resolver & Decision Ledger.** Competing claims for the same decision (e.g., "5 pages"
  vs. "8 pages") are shown side by side with no auto-selected winner; every resolution is recorded
  as an append-only, timestamped `DecisionRecord`.
- **Client Reply Loop.** Reply text is mapped to open questions; ambiguous replies are flagged
  `needs_choice` rather than silently resolved; each application produces a new immutable revision
  (`v1`, `v2`, …) with a semantic diff against the previous one.
- **Prioritised client questions.** Ranked by a transparent, visible formula —
  `priority = 10×severity + 3×weight + 2×dependents` — so users can see why a question outranks
  another, not just that it does.
- **Readiness gate & completeness score.** A binary `BLOCKED`/`READY FOR REVIEW` gate with named
  blockers, plus a separately-computed weighted percentage
  (`round((verifiedRequiredWeight / totalRequiredWeight) × 100)`).
- **Exports.** Markdown, plain text, a versioned JSON schema (`schemaVersion: "1.2.0"`), and print.
- **Local persistence.** Session state only, capped at 50,000 UTF-16 units, with corruption
  fallback and an explicit "Clear saved data" control. No raw binary files are ever persisted.

### 4.2 Explicitly out of scope
- Cost estimation, pricing, or quoting.
- Delivery/project management or task tracking.
- Legal sign-off or contract generation.
- Cloud sync, accounts, or any backend/API — this is a local-first, zero-telemetry tool by design.
- Scanned-image OCR (text-layer PDFs only at this stage).

## 5. Requirement Coverage (by decision pack)

| Pack | Required decisions | Advisory slots | Intended use |
|---|---|---|---|
| `website` | 7 (`deliverable`, `pages`, `features`, `contentOwner`, `deadline`, `done`, `budget`) | 10 (`style`, `cms`, `hosting`, `domain`, `integrations`, `seo`, `analytics`, `accessibility`, `languages`, `approvalProcess`) | High-coverage pack for website/web-app requests |
| `general` | 7 (same core six + `budget`) | 1 (`style`) | Conservative fallback for non-website requests — intentionally limited to avoid false confidence outside its tested domain |

## 6. Success Metrics (measured, not projected)

Benchmarked against a 30-fixture synthetic gold set (`tests/fixtures/gold-set.json`,
`tests/unit/gold-set.test.ts`) — **synthetic test fixtures, not a user study**:

| Metric | Score |
|---|---|
| Vague-term precision / recall | 0.88 / 0.88 |
| Missing-decision recall | 1.00 |
| Conflict precision / recall | 1.00 / 1.00 |
| Reply-mapping accuracy | 0.9667 |

Measured on synthetic regression fixtures; real-world accuracy has not yet been established.

Deterministic analysis latency (same test suite, Node/Vitest):

| Input size (UTF-16 units) | Elapsed |
|---|---|
| 1,000 | 7.10 ms |
| 10,000 | 34.32 ms |
| 50,000 | 230.99 ms |
| 100,000 | 346.65 ms |

**No real-user usability data exists yet.** The planned exploratory study (small convenience
sample of freelancers, consented and anonymised, rating question clarity and measuring missed
gaps/false confirmations) remains planned, not conducted. This PRD will not claim otherwise, and
neither should any pitch material built from it.

## 7. Non-Functional Requirements

- **Privacy:** 100% in-browser execution (main thread + Web Worker). Zero telemetry, zero
  analytics, zero backend calls, zero third-party LLM calls.
- **Security:** Strict CSP (`object-src 'none'`, `base-uri 'none'`, `form-action 'none'`,
  `connect-src 'self'`); no `innerHTML`/`eval`/dynamic code execution on any user- or
  source-derived text.
- **Performance:** Deterministic engine runs in a Web Worker with a watchdog against runaway
  input; input is capped (file size, page count, pixel count, character count) to bound worst-case
  processing time.
- **Accessibility:** Keyboard-navigable workspace, `aria-live` status regions, skip links, visible
  focus states. *A full screen-reader pass and formal WCAG audit are tracked as open items, not
  claimed as complete* (see `docs/LIMITATIONS.md`).

## 8. Known Limitations (stated, not hidden)

1. Deterministic rules, not generative AI — novel phrasing outside configured rule packs stays
   unresolved rather than guessed.
2. `general` pack is intentionally conservative relative to `website`.
3. No OCR for scanned/image-only PDFs.
4. Local-only persistence; no cross-device sync.
5. `READY FOR REVIEW` measures configured-decision coverage only — it is not legal, financial, or
   technical sign-off.

## 9. Roadmap (explicitly future-scope, not committed)

Multilingual support, handwriting/OCR, a Reference-to-Build Compare & Map tool, voice-guided
clarification, team sharing, and third-party integrations are candidate ideas considered only
after the committed scope above passes its acceptance checks — they are not implied commitments
of this PRD.
