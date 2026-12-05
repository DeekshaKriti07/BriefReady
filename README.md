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
- Seven required decisions (including Budget) plus advisory Style; Example 1 stays **14% BLOCKED**, and the example client reply reaches **57% BLOCKED**.
- Editable brief, clarification questions, copy/export helpers and append-only replies.
- Current responsive workspace, About, Privacy, Usage & limitations, Help and a designed 404 page.
- Internal navigation and browser Back/Forward preserve the workspace in memory. Reloading or closing the tab can lose it.
- The currently used, paused 2D illustrative example. Its three required files were moved from `src/studio/` into `src/ui/`; it is not an evidence source or a 3D world.
- Core unit/property tests, relevant E2E specifications, one used local browser QA harness, rule-pack drafts and corpus placeholder.

## What was removed from this edition

- The entire old `src/studio/` tree and alternate studio entry, old shell and unused root stylesheet. Only three still-used 2D/base-style pieces were relocated before removal.
- Compare & Map, speech, file extraction, cinematic intro and all old decorative media/models.
- Runtime dependencies **fflate, mammoth, pdfjs-dist, tesseract.js, tesseract.js-core, three, vosk-browser** and dev dependency **@types/three**.
- Studio-only unit and E2E tests, obsolete manual harnesses, design generators, model-download/preparation scripts, unused fonts, redundant reports, old QA/build folders and historical release archives.
- `build:studio`, `test:studio`, asset-preparation scripts and the orphan speech-specific dependency override.

Five runtime dependencies remain: `@codemirror/state`, `@codemirror/view`, `codemirror`, `comlink`, `zod`. All are imported by retained code. Development dependencies support TypeScript, Vite, Vitest/property tests, Playwright and axe; they are intentionally retained. Transitive and cross-platform tool packages are not mistakenly classified as unused direct dependencies.

This edition has no dormant studio build to enable. The original project was preserved separately as a backup and is **not** included in this ZIP. The core compiler/engine/patch/question rule behavior was not modified by cleanup. The previously proposed F1–F10 work is not claimed implemented by this pass.

## Verification

| Check | Actual result |
|---|---|
| Typecheck | PASS |
| `pnpm test` | **111 passed, 0 failed, 17 files** |
| `pnpm build:judging` | PASS |
| `node scripts/check-cleanup.mjs` | 32 reachable application source files; **0 orphan files**; all five runtime dependencies used |
| `pnpm check:security` | Eight scoped static/build assertions PASS; not a penetration test |
| Frozen/offline lockfile-only verification | PASS; no registry downloads or version upgrades |
| Real supplied-browser QA harness on this build | **19 PASS, 0 FAIL**, including seven axe scans with zero violations/incomplete checks in the scanned public-page states |
| Playwright execution here | Preflight exit 2, **0 tests run / 0 passes**: missing authorized supplied-browser endpoint |

The prior combined 177 figure included 65 removed studio tests and one now-obsolete studio-label assertion: **177 − 65 − 1 = 111**. Do not present the old total as the cleaned core count. Counts are not coverage percentages or accuracy scores.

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
