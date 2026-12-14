# AI assistance disclosure — clean core edition

An Arena.ai assistant generated and revised much of the application, drafts of its rule packs/lexicon, tests and documentation during the earlier project work. It subsequently created this core-only edition at the user's request, removed legacy UI/optional dependencies, relocated the still-used 2D illustration and base styles, simplified entry/configuration, pruned the existing lock graph and ran the checks recorded in README.md and evidence/.

The assistant generated public-page copy and provisional usage/privacy explanations. No human legal/security review is asserted. Rule packs are drafts; no named human reviewer, interview, consented request corpus, team contribution, metric or contribution statement was fabricated. Synthetic regression/property examples remain test fixtures, not real research data.

The original project was preserved as a backup outside this edition. This archive deliberately omits its historical redesign reports/assets and unsupported studio. That cleanup is not a new implementation of the proposed F1–F10 semantic fixes, authentication or backend.

Only the supplied browser was used. No second browser, external upload, registry download, account change, public push or deployment occurred in this cleanup pass. Local QA is not a Playwright/remote CI pass. Current results, commands and limitations have a single source of truth: ../README.md.

There are no generated raster artworks or videos in this edition. Font and runtime-library notices are included separately.

## Incremental conflict and reply-mapping contribution

AI assistance was used to inspect, design, implement and test the incremental conflict-detection and reply-mapping changes in PR #1. The contribution adds canonical scalar comparisons, negation-aware conflict handling, ambiguity-safe replies, conflict-specific questions, UI explanations and JSON conflict evidence. It was manually integrated with the existing JSON export and TXT/MD/PDF/DOCX extraction/provenance contracts rather than replacing them.

This PR does not claim the complete multi-source intelligence layer. Source IDs, source roles, per-source reviewed-evidence eligibility and pack-version tracking are explicitly deferred to a separate design shared with the backend/extraction owner.

### PDF dependency disclosure

- `pdfjs-dist` 6.5.438 (Mozilla PDF.js distribution), **Apache-2.0**. Used to extract text from PDF attachments in the browser. Vite emits the PDF worker as a same-origin build asset. See [third-party notices](../public/THIRD-PARTY-NOTICES.txt).
