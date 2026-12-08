# BriefReady 3-Minute Demo Script

1. **Problem & Trust Model (0:00–0:30)**
   - Freelancers and small agencies lose days to vague client messages, hidden scope contradictions, and guessed brief fields.
   - BriefReady runs 100% locally in a Web Worker: no backend, no LLM guesswork, and a strict **Quote-or-Blank** invariant (`source.text.slice(start, end) === quote.text`).

2. **Load Guided Demo & Inspect Findings (0:30–1:15)**
   - Click **Load guided demo** (`#load-demo`). Note the explicit `Synthetic demo — not client evidence.` banner.
   - Click a highlight in the editor or a finding card in **Review** to demonstrate two-way jump & sync (`BR-201` vague terms, `BR-101` facts, `BR-302` missing/unconfirmed fields).
   - Point out the **Readiness** gate (`BLOCKED`) and separate weighted `completenessScore` with its explicit formula (`verified required weight / total required weight × 100`).

3. **Evidence Inbox & Reviewed Eligibility (1:15–1:50)**
   - Drop or select a `.txt`, `.md`, `.docx`, or `.pdf` file into the **Evidence Inbox**.
   - Show that extracted text starts as `pending_review` and **cannot** settle fields or resolve conflicts until explicitly clicked **Accept**.
   - Click **Accept** (or **Reject** / **Re-review**) to show strict eligibility enforcement.

4. **Conflict Ledger & Non-Destructive Reply Revisions (1:50–2:35)**
   - Enter or trigger a conflict (e.g., `5 pages` vs `8 pages`, or `₹50k` vs `₹80k`). Nothing is preselected.
   - Enter a rationale, choose one quote, and inspect the append-only **Conflict Ledger** (`rev 1`). Change or clear the choice to show immutable history.
   - Submit a client reply (`Need by 20 Dec.`) and step through **Scope Changes** (`v1 -> v2 -> v3`) with Previous/Next revision controls without overwriting the original request.

5. **Verified Exports & Privacy Reset (2:35–3:00)**
   - Export **Reviewed Markdown**, **Plain Text**, and **Verified JSON (`schemaVersion: 1.2.0`)**, highlighting `[Verified: “...” [start, end)]`, `[Filled by you]`, and `To be confirmed`.
   - Click **Clear saved data** to wipe local persistence (`briefready:session:v1`).
