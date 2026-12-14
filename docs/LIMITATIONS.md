# BriefReady Known Limitations

1. **Deterministic Rule Engine (No Generative AI)**
   - BriefReady uses deterministic, inspectable rules (`packs/website.json`, `packs/general.json`) rather than an LLM. Novel phrasings or domain jargon outside configured rules remain unresolved (`To be confirmed`) rather than guessed.

2. **Website vs. General Coverage**
   - `website` has 7 required and 10 advisory slots. `general` has 7 required and 4 advisory slots. Coverage on real client requests: **not yet measured**.

3. **No Scanned-Image OCR**
   - PDF extraction uses `pdfjs-dist` for embedded text layers. PDFs with no readable text are rejected. A mixed PDF can return text from readable pages and warn about pages without readable text. OCR is unavailable.

4. **In-Memory Workspace & Input Cap**
   - The workspace discards request data on reload or close. The request cap is 50,000 UTF-16 code units. The validator message is “Keep the complete request within 50,000 characters.”

5. **Guidance, Not Approval**
   - The workspace headline is the rounded percentage of required decisions settled. `completenessScore` in the export is a separate weighted metric. `READY FOR REVIEW` means the configured blockers are clear. It does not certify pricing, sign-off, feasibility, or acceptance.

### Exploratory request cases

- **BR-S05, vague style.** In “A polished website for an imaginary chalk museum,” the current Website pack flags “polished” as unclear style and confirms only “website” as the deliverable.
- **BR-S25, ordinal reply.** After “Website for an invented pebble fair,” the client reply “Go with the second one” was left unmapped. The settled count remained 1 of 7 and the gate remained BLOCKED.
- **BR-S26, revocation.** In a request containing “6 pages” followed by “We no longer need 6 pages,” the first count stayed confirmed and the later mention was flagged unclear. The brief still shows “6 pages” and displays a warning beside the Pages field. This warning leaves the settled count unchanged. It applies to later verified negations of the same wording within the same source.
- **BR-S27, feature exclusion.** For “Features: search, catalogue. No sign-in,” the reconciled engine confirmed “search, catalogue” and classified “No sign-in” as unclear. The settled Features field retained “search, catalogue.”
- **BR-S28 (CON-1), long feature list.** In the synthetic 14-item list, the Features field settled as “blog”. No simple-versus-long-list alert appeared.

Deletion audit: 7 of 7 recall and 7 of 7 precision on 7 synthetic cases.
