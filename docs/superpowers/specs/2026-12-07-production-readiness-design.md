# BriefReady Production Readiness Design

## Intent

BriefReady must become a clean, truthful, judging-ready implementation of the Round 1 proposal. Its job is narrow: preserve a project request, identify what is Confirmed, Unclear, Missing, or conflicting, attach exact evidence, generate clarification questions, and rebuild a reviewable brief after reviewed client replies.

The product must never imply market validation, accuracy, approval, feasibility, pricing, delivery readiness, or cloud/backend capabilities that have not been demonstrated. The PDF is a planning source, not proof that a planned feature works; repository behavior and passing acceptance tests are the evidence for implementation claims.

## Approved Approach

The approved approach is the **spec-faithful product cut**.

Two alternatives were rejected:

- A conservative cleanup would leave the misleading readiness percentage, exposed rule-pack selector, sample loaders, stale claims, and redundant disclosures in place.
- A full visual rebuild from the PDF would replace working interaction patterns and create unnecessary regression risk. The PDF supplies product requirements and truth boundaries, not a requirement to reproduce its page design.

The selected approach preserves the current local TypeScript/Vite/CodeMirror/Worker architecture, the current visual identity, and all three agreed improvements, while surgically removing demo-driven or misleading product surface area.

## Visual Preservation Constraint

This is not a redesign. Preserve the current:

- colour palette and light theme;
- typography and type scale;
- particle hero and existing motion behavior;
- button, link, input, card, tab, badge, and focus styles;
- header, workspace, results, public-page, and footer visual language;
- spacing, responsive breakpoints, and overall page composition.

New required behavior—such as recording a reviewed conflict choice—must reuse existing button, card, form, tab, and status patterns. Do not introduce a new theme, component library, visual motif, layout system, or alternate design direction. CSS changes are limited to removing orphaned selectors, hiding no required content, and fitting retained/new behavior into the existing system.

## Product Truth

### What BriefReady does

1. Accepts one pasted request or reviewed extracted text.
2. Preserves the original wording and exact locations.
3. Labels findings Confirmed, Unclear, Missing, or conflicting.
4. Fills a brief field only from a verified quote and location.
5. Generates prioritised clarification questions.
6. Imports TXT, Markdown, DOCX, and text-layer PDF locally into an Evidence Inbox; extracted text requires human review before use.
7. Shows both sides of a conflict, lets the user record an explicit reviewed choice, and never chooses by source order or upload time.
8. Keeps an in-memory history of reviewed conflict choices and client-reply revisions.
9. Maps reviewed client replies to questions without guessing and shows scope changes.
10. Exports reviewable Markdown, plain text, and verified JSON.

### What BriefReady does not do

- It does not estimate cost, price work, approve a project, certify feasibility, or manage delivery.
- It does not claim market research, user-testing results, accuracy rates, time savings, or production usage.
- It has no application backend, account system, cloud saving, analytics, or AI service call.
- OCR remains out of scope for this release. Scanned PDFs must be rejected or clearly reported as having no usable text.
- Compare & Map, voice guidance, team sharing, integrations, and persistent project history remain future work.

## Primary User Flow

```text
Paste request or review imported text
  -> Clarify request
  -> Review source-bound findings and blockers
  -> Copy questions for the client
  -> Edit the generated brief/checklist
  -> Inspect conflicts and explicitly record a reviewed choice when known
  -> Paste a reviewed client reply
  -> Inspect question mapping and scope changes
  -> Copy or export the reviewed result
```

This is one continuous workspace. Public information pages may remain, but the root page prioritises the task rather than a marketing experience.

## Interface Reduction

### Remove

- “Try Example 1”, sample-request dropdown, embedded example strings, and “Load demo reply”.
- The interpretation/scanner demonstration and its controls.
- The readiness percentage, percentage meter, percentage delta, and all copy built around `14%`, `57%`, or similar orientation scores.
- The visible rule-pack dropdown and copy exposing draft pack internals.
- Collapsible onboarding and collapsible source-declaration settings.
- Preview/evaluation/pending-integration copy that is stale after integration.
- Repeated explanations and controls that do not help complete the workflow. Existing visual components remain unchanged when still used.
- Any public claim not supported by code and a reproducible test.

### Keep and simplify

- A compact product header, one-sentence purpose, privacy notice, and direct jump to the workspace.
- The existing particle hero, heading motion, Pixel Trail, marketing CTA, public pages, FAQ, and motion controls, with factual copy only.
- CodeMirror request editor, character limit, file import, clear action, and one primary “Clarify request” action.
- Content-owner declaration and reference date as plainly labelled inline safeguards; they remain user declarations and never inferred evidence.
- Evidence Inbox review gate, original/extracted distinction, provenance, limits, and recoverable errors.
- Review, Brief, Questions, Decision Ledger, and Scope Changes as keyboard-accessible tabs. Tabs are not dropdowns and directly represent the five planned result views.
- Evidence quotes, locations, provenance chips, conflict cards, question ranking explanations, `To be confirmed`, and `Filled by you` distinctions.
- Client-reply author declaration, content-owner declaration, ambiguity handling, original/reply comparison, and change history for the current in-memory session.
- Decision Ledger controls that begin with nothing selected and append a reviewed choice to history only after an explicit action.
- Concise About, Privacy, Usage, and Help routes containing only current facts.

### Progressive disclosure that remains justified

Native disclosure is retained only where it prevents the main result from becoming unreadable:

- “Why this was flagged” trace for a finding.
- Detailed added/removed/updated diagnostic history in Scope Changes.
- Blocker lists and evidence lists when they are long.

These disclosures explain evidence and history; they are not decorative dialogs or hidden primary actions.

## Rule-Pack Selection

The UI will not ask users to understand rule packs. The engine will select internally:

- Use the Website pack when explicit website/site/web-page wording is present.
- Otherwise use the General pack.

The selected pack ID remains visible in verified JSON for auditability. Automatic selection is deterministic, testable, and override-free in the production UI. Internal APIs may retain an explicit pack option for tests and future integrations.

The release makes a strong coverage claim only for website requests, which are the proposal's worked domain and have the complete required-decision checklist. Other requests use the General pack conservatively: unsupported deliverables and decisions remain unresolved, and the product must not claim broad-domain completeness. Production readiness does not permit inventing generic rules merely to fill more fields.

## Readiness and Status

The percentage is removed because equal-weight arithmetic looks more authoritative than it is. The interface uses only:

- `BLOCKED` when configured blockers remain.
- `READY FOR REVIEW` when configured blockers are clear.
- Factual text such as “3 of 7 required decisions have verified evidence” and a named blocker list.

`READY FOR REVIEW` never means approved, complete, feasible, priced, or safe to begin delivery. This exact limitation appears next to the status and in exported metadata.

The engine may calculate settled and total counts. Percentage and delta-point fields will be removed from the product contract and JSON export rather than merely hidden, because no supported consumer exists and the user explicitly requested removal of false metrics. The JSON schema version will be incremented.

This is a coordinated contract migration covering `Analysis`, readiness metadata, patch results, scope changes, live announcements, JSON export, fixtures, and every schema consumer. Machine gate values remain `READY | BLOCKED` for a small stable contract; human-facing copy renders `READY FOR REVIEW | BLOCKED`.

## Reviewed Conflict Decisions and History

The Decision Ledger owns conflict resolution. Each unresolved conflict displays both or all verified claims side by side, with no selected control. The user may select one quoted claim and activate a separate **Record reviewed choice** action.

Each appended decision record contains:

- stable decision-record ID;
- conflict ID and slot;
- selected diagnostic ID;
- exact quote and source location inherited from that diagnostic;
- monotonically increasing in-memory revision number;
- previous decision-record ID when a choice is changed;
- a user-reviewed marker.

No wall-clock timestamp is required; revision ordering is deterministic and sufficient for the session history. Changing a choice appends a new record and retains the prior record. A user may also clear the current choice, which appends an unresolved revision rather than deleting history.

A current reviewed choice may settle the conflicted field because it still references a verified quote and location. The conflict evidence remains visible in the ledger and export, the conflict blocker clears only for that reviewed choice, and no upload/source order is consulted. Reloading clears this history because persistent projects are out of scope.

Client replies append additional analysis revisions to the same in-memory history. The Scope Changes screen can move across recorded revisions and show original source, appended reply, field changes, blocker changes, mappings, and reviewed conflict choices for each transition.

## Evidence and Brief Invariants

- Every settled field has at least one verified diagnostic ID.
- Every diagnostic quote exactly matches the source substring at its location.
- Every conflicted slot stays `To be confirmed` and blocks readiness.
- A conflicted slot may become settled only through a current reviewed decision record that points to one of that conflict's verified diagnostics.
- Every conflict evidence item links to a diagnostic for the same slot.
- Unreviewed extracted text cannot become analysis input.
- Manual brief/checklist edits are labelled `Filled by you` and never enter engine evidence or readiness.
- Reply mappings reference only diagnostics within the appended reply; ambiguous and conflicting portions remain unresolved.
- No source order, upload time, or file order chooses a conflict winner.
- Decision changes append history; they never overwrite or delete the earlier reviewed choice.

## Error, Empty, and Loading States

- Empty request: inline instruction to paste or import a request; no analysis starts.
- Worker startup/failure: clear local-processing status and retry guidance.
- Analysis/extraction loading: disable only affected controls and name the operation.
- Unsupported, oversized, empty, scanned, or malformed files: preserve the current request and show a specific recoverable error.
- Stale results after source/declaration changes: mark results stale and disable reply application until re-analysis.
- Empty conflict feed: state that no conflicts were detected by current rules, not that the request is conflict-free.
- Unmapped/ambiguous reply: show the unresolved text and do not settle a question.
- Conflict decision with no selection: disable the record action and explain that nothing has been chosen.
- Invalid or stale decision evidence: keep the slot unresolved, preserve history, and require re-analysis/review.
- Export/copy failure: preserve visible text and provide keyboard-copy fallback.

## Accessibility and Responsive Requirements

- Every operation works by keyboard, including tabs, evidence jumps, imports, brief editing, copying, and reply application.
- Focus moves to meaningful headings after analysis and to the editor after evidence jumps.
- Dynamic status uses restrained live regions; no repeated percentage announcements.
- Status never relies on colour alone.
- All form fields have persistent labels and specific error relationships.
- The workspace works at 375, 768, and 1440 CSS pixels without horizontal overflow.
- Body and form text remain readable at 200% zoom; interactive targets meet the existing tested target-size requirements.
- Reduced-motion support becomes trivial after decorative motion is removed.

## Architecture

The implementation remains a static, local-first Vite application:

```text
UI and CodeMirror
  -> Web Worker + Comlink bridge
  -> deterministic segmentation, matching, quote verification, conflict detection
  -> brief/question/reply/scope outputs

File input
  -> local TXT/MD/DOCX/PDF extraction
  -> human review gate
  -> reviewed text and provenance
  -> same deterministic engine
```

There is intentionally no application backend. “Backend” in the team plan means contracts, extraction, processing, version diff, and export layers running locally. Deployment serves static assets with security headers and explicit route rewrites.

## Code Reduction

Only code made unreachable by the approved removals—sample loaders, demo reply, sample dropdown, interpretation scanner, readiness percentage presentation, and obsolete disclosures—will be deleted. The current marketing, motion, theme, and component dependencies remain because the visual UI is explicitly preserved.

Production modules remain focused and cleanup checks must report no orphaned source files after the surgical removals.

## Documentation and Claims

- README becomes an accurate product/development/deployment guide, not a temporary disclaimer.
- Help/About/Privacy/Usage copy reflects the implemented state and removes “pending integration” statements that are no longer true.
- AI-use disclosure remains accurate.
- Test counts and CI results are not hard-coded into product copy or README; links or commands are provided instead.
- Deployment instructions describe the static Netlify example and its limitations without claiming a live production service unless a deployed URL is actually verified.

## Export Surface

The Brief view provides explicit actions for:

- Copy Markdown;
- Download `.md`;
- Copy plain text;
- Download `.txt`;
- Download verified `.json`;
- Print through the browser's native print flow.

Markdown and plain-text exports include the current reviewed brief, checklist, questions, blockers, conflict decisions, and revision summary. They visibly distinguish verified quotes, unresolved fields, and manual `Filled by you` edits. JSON remains the machine-readable evidence export and excludes manual draft edits unless they are represented in a separate clearly labelled user-edit section.

## Validation and Release Gate

Fixtures will no longer depend on product sample buttons. Tests enter explicit source and reply text directly, so fixtures validate real controls rather than demo helpers.

Release requires:

1. Contract, engine, extraction, verifier, conflict, reply, property, and export tests pass.
2. Quote-or-Blank, conflict-order independence, reviewed-evidence, stale-result, and ambiguity fixtures pass.
3. Playwright covers the full empty-to-export flow, all five result views, conflict choice/history, all file types, keyboard operation, responsive widths, and axe scans. Safe committed or deterministically generated TXT, MD, DOCX, and text-layer PDF fixtures are required; product demo controls are not fixtures.
4. TypeScript checks both application and any remaining isolated TypeScript configs.
5. Production build, cleanup/reachability, public-site security assertions, and frozen-lockfile install pass.
6. The deployable artifact and Netlify configuration are verified locally, including routes, 404 artifact, CSP/security configuration, worker bundle, and extraction dependencies.
7. CI is green on the exact submitted commit and the repository is clean.

If judging requires a live URL, submission readiness additionally requires a separately authorised deployment and verification of static routes, response headers, worker loading, and file extraction on that actual host. This design makes the repository ready to deploy; it does not itself authorise deployment to an account.

Passing automated checks is evidence for those checks only, not proof of perfect software, WCAG certification, security certification, or user validation.

## Non-Goals

- Building a server or database.
- Adding authentication, accounts, persistence, analytics, or cloud uploads.
- Adding LLM/API inference.
- Adding OCR for scanned PDFs.
- Adding more rule-pack types before General and Website behavior is reliable.
- Reproducing the PDF’s print layout as the website visual design or otherwise redesigning the current interface.
- Inventing testimonials, adoption numbers, research results, performance claims, or support channels.

## Success Criteria

The release is ready for judging when a new visitor can paste or import a real request without encountering demo content, understand every supported and unsupported decision, inspect evidence and conflicts, apply a reviewed reply without guessing, export the result, complete the entire flow by keyboard at supported widths, and verify every product claim against current code or test evidence.
