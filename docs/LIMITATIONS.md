# BriefReady Known Limitations

1. **Deterministic Rule Engine (No Generative AI)**
   - BriefReady uses deterministic, inspectable rules (`packs/website.json`, `packs/general.json`) rather than an LLM. Novel phrasings or domain jargon outside configured rules remain unresolved (`To be confirmed`) rather than guessed.

2. **Website vs. General Coverage**
   - `website` is the high-coverage pack (`7` required decisions plus `9` advisory slots). `general` is intentionally conservative (`deliverable`, `deadline`, `definition of done`) to avoid false confidence on non-website projects.

3. **No Scanned-Image OCR**
   - PDF extraction uses `pdfjs-dist` for embedded text layers. Scanned/image-only PDFs produce `needs_review` warnings and empty/partial text rather than running client-side OCR.

4. **Local-Only Persistence & Input Cap**
   - Session state persists locally in `localStorage` (`briefready:session:v1`, capped at `50,000` UTF-16 code units for interactive requests) and never syncs across devices or uploads raw binary files.

5. **Guidance, Not Approval**
   - `READY FOR REVIEW` and `completenessScore` measure only whether configured required decisions have verified evidence or explicit conflict choices. They do not certify pricing, legal sign-off, technical feasibility, or client acceptance.
