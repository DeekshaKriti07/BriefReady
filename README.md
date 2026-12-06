# BriefReady — clean core edition

The local client-request checker, current cream/pastel workspace, public pages, shared footer and 404 page—without the older cinematic/studio UI or its dependencies. **This is the current status document for this edition.**

## Start here

Requires Node.js **24.x** and pnpm **12.25.1**.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Production build and preview:

```sh
pnpm build
pnpm preview --host 0.0.0.0
```

Open the URL printed by Vite (normally port 4173 for preview). `dist/` is included as a ready-to-serve static build. Use HTTP, not `file://`; the module worker needs a web origin. The public checker requires no model downloads, OCR preparation, API key, database or account.

## What remains

- Source-backed local rule analysis, diagnostics, source navigation and readiness blockers.
- Local-only document extraction supporting `.txt`, `.md`, `.docx` (`mammoth`), and `.pdf` (`pdfjs-dist` with a locally bundled worker; no remote CDN, no network fetch, and no OCR).
- **Phase 5 production PDF layout reconstruction (`src/extract/pdf-layout.ts`):** deterministic, conservative per-page layout reconstruction integrated into `src/extract/pdf.ts` handling single-column pages, two-column prose reordering, row-wise colon and colon-less wrapped key-value tables, per-region gutters around full-width headings/footers, empty-EOL and intra-column whitespace preservation, stream-order fallback for rotated/vertical/RTL (Arabic/Hebrew/Syriac/Thaana) scripts and ambiguous/overlapping baselines, complete disjoint meaningful-item accounting, and deduplicated page/line decorative letter-spacing warnings.
- **Scanned / image-only PDFs:** intentionally rejected when they contain no extractable text, with an explicit warning/error that OCR is not enabled (OCR is not supported).
- **PDF provenance export (`schemaVersion: "1.1.0"`):** JSON exports (`buildJsonExport()` / `JsonExportSchema`) include `sourceProvenance` with PDF `pageCount`, per-page UTF-16 `pages` spans (including zero-length spans for blank pages), and `evidencePages` (`diagnosticId`, `quote`, `pages`) mappings verified against the final reconstructed UTF-16 source text.
- Seven required decisions (including Budget) plus advisory Style; Example 1 stays **14% BLOCKED**, and the example client reply reaches **57% BLOCKED**.
- Editable brief, clarification questions, copy/export helpers and append-only replies.
- Current responsive workspace, About, Privacy, Usage & limitations, Help and a designed 404 page.
- Internal navigation and browser Back/Forward preserve the workspace in memory. Reloading or closing the tab can lose it.
- The currently used, paused 2D illustrative example. Its three required files were moved from `src/studio/` into `src/ui/`; it is not an evidence source or a 3D world.
- Core unit/property tests, relevant E2E specifications, one used local browser QA harness, rule-pack drafts and corpus placeholder.

## What was removed from this edition

- The entire old `src/studio/` tree and alternate studio entry, old shell and unused root stylesheet. Only three still-used 2D/base-style pieces were relocated before removal.
- Compare & Map, speech, cinematic intro and all old decorative media/models.
- OCR and speech runtime dependencies **fflate, tesseract.js, tesseract.js-core, three, vosk-browser** and dev dependency **@types/three** (`mammoth` and `pdfjs-dist` were later restored strictly for local document/PDF extraction).
- Studio-only unit and E2E tests, obsolete manual harnesses, design generators, model-download/preparation scripts, unused fonts, redundant reports, old QA/build folders and historical release archives.
- `build:studio`, `test:studio`, asset-preparation scripts and the orphan speech-specific dependency override.

Seven runtime dependencies are active and imported by retained code: `@codemirror/state`, `@codemirror/view`, `codemirror`, `comlink`, `mammoth`, `pdfjs-dist`, and `zod`. All seven are verified reachable from `src/main.ts` (`node scripts/check-cleanup.mjs`). Development dependencies support TypeScript, Vite, Vitest/property tests, Playwright and axe; they are intentionally retained. Transitive and cross-platform tool packages are not mistakenly classified as unused direct dependencies.

This edition has no dormant studio build to enable. The original project was preserved separately as a backup and is **not** included in this ZIP. The core compiler/engine/patch/question rule behavior was not modified.

## Verification

| Check | Actual result |
|---|---|
| Typecheck (`pnpm typecheck`) | PASS |
| `pnpm test` (`vitest run`) | **220 passed, 0 failed, 24 files** |
| `pnpm build` | PASS (locally bundled PDF.js worker; no CDN) |
| `node scripts/check-cleanup.mjs` | 38 reachable application source files; **0 orphan files**; all seven runtime dependencies used |
| `pnpm check:security` | Eight scoped static/build assertions PASS; not a penetration test |
| Phase 5A layout test integration (`tests/unit/pdf-layout.test.ts`) | **44 tests** (including **420 `fast-check` generated property cases**) directly exercising `src/extract/pdf-layout.ts` |
| Phase 4J real PDF.js validation (`tests/unit/pdf-real-adapter.test.ts`) & PDF extraction tests (`tests/unit/extract-pdf.test.ts`) | **11 tests** + **20 tests** PASS |
| Frozen/offline lockfile-only verification (base cleanup baseline) | PASS; no registry downloads or version upgrades |
| Playwright execution here | Preflight exit 2, **0 tests run / 0 passes**: missing authorized supplied-browser endpoint |

Counts are not coverage percentages or accuracy scores.

### Phase 5B manual browser QA results

| Test | Result |
|---|---|
| Two-column PDF extraction | PASS |
| Two-page mixed-layout PDF extraction | PASS |
| Evidence highlighting | PASS |
| Page 1 and page 2 provenance | PASS |
| JSON export provenance | PASS |
| Scanned/image-only PDF handling | PASS |
| TXT regression test | PASS |

The initial offline resolver lacked cached cross-platform metadata, so the existing lockfile graph was pruned by reachability without changing retained versions/integrities. Package-manager frozen offline validation then passed. Tests/build used already-installed packages through a local workspace-only symlink, not a fresh network install. That symlink and installed packages are excluded from the archive. A clean online installation on another machine remains to be checked; required package-manager lock entries are retained.

Evidence is limited to current results in `evidence/`: `final-validation.txt`, `lockfile-frozen-verification.txt`, `lockfile-pruning.json`, `cleanup-checks.json`, `cleanup-inventory.json`, `browser-results.json` and security results. Historical/failed intermediate logs are not packaged as current release evidence.

### Commands

```sh
pnpm typecheck
pnpm test
pnpm check:security           # run after building
node scripts/check-cleanup.mjs
pnpm test:e2e                # authorized existing browser here, or a separate CI runner
pnpm test:corpus             # intentionally reports BLOCKED while real data is absent
```

The included CI workflow is configuration, not proof of a green remote run. It has not been pushed or executed remotely. In a separate authorized CI runner it installs Chromium; no second browser was installed/launched in the authoring environment.

## Public pages and hosting

Paths: `/`, `/about`, `/privacy`, `/terms`, `/help`. Unknown routes render the 404 interface. `netlify.toml` is an **undeployed example**, with explicit public-page rewrites, HTTP 404 fallback and response security headers. Hosting assumes domain-root Vite base `/`; subpath hosting needs separate configuration and testing. Vite preview is an SPA server and can return HTTP 200 for unknown paths even when the 404 interface appears. Verify actual HTTP status codes and headers on the selected host.

The single manual harness under `tests/manual/public-site/` was used for current browser checks. After installation/build, `python3 tests/manual/public-site/serve.py` starts it locally on port 4202; open `/__qa/` and run the checks. This Python server includes a test-only evidence writer: **never deploy it as the application/backend**.

## Security, privacy and open items

- Quote-or-Blank, literal UTF-16 source offsets and existing engine input bounds are retained. New public page rendering uses safe text nodes and same-origin navigation.
- CSP remains restrictive with its existing inline-style and WASM-compilation allowances; this is not a claim those allowances are required or a complete security audit.
- No accounts, Google sign-in, database, cloud project saving, API backend or server-side rate limiting is delivered. These were deferred by the user.
- No analytics or request-text cloud API is added. The web host still receives asset/page requests and may keep request metadata; see the in-app Privacy page.
- Core source/sink policies and scoped static checks passed. No remote dependency advisory scan, full regex/ReDoS audit, penetration test, production TLS/header check or security guarantee is claimed.
- The General pack is a narrow draft and currently recognises only the website deliverable. Rule packs/lexicon are AI-drafted, not human-reviewed semantic understanding. READY is not a delivery/pricing/approval guarantee.
- Real interviews/evaluation corpus are absent. `corpus/index.json` remains empty; synthetic unit/property fixtures are not evaluation data. Corpus metrics are not claimed.
- Full screen-reader/keyboard/mobile-device/print acceptance, real Playwright passes, saved visual baselines, production deployment, final legal text and operator/support details remain open. The seven new public-page axe scans do not certify every workspace state.
- Application licence and public repository/hosting decisions remain private/undecided. No licence grant, deployment, push, invented human review or contribution statement is implied.

See `docs/AI-USE.md`, `packs/REVIEW.md` and `public/THIRD-PARTY-NOTICES.txt` for provenance and upstream notices.
