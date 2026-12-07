# BriefReady · hero motion and marketing handoff

## Implemented

- **Inline Galaxy particle wordmark:** “BriefReady”, with the supplied Canvas 2D engine, spiral intro, 12 gradient tones, glow, cursor repulsion, click burst and spring return. No blocking splash, timer gate or forced delay before using the workspace.
- **Bounce Up on site headings:** `spring-text-engine@0.1.5` and `@react-spring/web`, numeric `{opacity:0,y:30}` → `{opacity:1,y:0}`, tension **420**, friction **12**, letter stagger **28ms**, mode **once**. No CSS transitions, CSS keyframes or framer-motion implement the heading effect. Alignment uses `justifyContent:'center'`, not a Tailwind dependency.
- **Existing semantic h1–h6 are retained:** their IDs and focus targets do not change. Small React islands animate their text inside aria-hidden spans; one stable accessible name is kept on each heading. Body paragraphs are not split or animated. Added/replaced analysis and public-route headings are observed and handled too.
- **Theme-matched presentation:** cream/oat page, a soft lavender/oat hero panel, sage CTA, serif editorial headings, local sans-serif particle glyphs. The exact particle colour stops remain `#e9e4ff` → `#09066e`; no claim is made of a pixel-identical dark General Sans reference render.
- **CTA and FAQ:** hero actions and a closing CTA lead to the real workspace and focus its heading. Six native details/summary FAQs explain actual capabilities, privacy, imports, uncertainty, readiness and saving/motion limits.
- **Expanded footer:** product/help/FAQ links, privacy and preview usage notes, back-to-top, truthful local-processing disclosure, and a second motion control. No invented contact inbox, company identity, legal ownership, testimonials, metrics, signup flow or backend.
- **Pause animations:** both controls synchronise. Pausing replaces particle movement with a settled static rendering, restores ordinary heading text and removes the Pixel Trail. System reduced-motion cannot be overridden by the control. Resuming/re-enabling motion mounts a fresh particle engine, so the intentional new mount runs its intro again; ordinary resize does not replay it.

## Approved stack change

The user approved React islands and the exact spring library. The existing vanilla TypeScript workspace, editor, extraction, worker and routing are not rewritten into React.

New exact runtime pins:

- `react`: `19.3.1`
- `react-dom`: `19.3.1`
- `spring-text-engine`: `0.1.5`
- `@react-spring/web`: `10.1.2`

New exact development pins: `@types/react@19.3.3`, `@types/react-dom@19.3.0`. Versions are recorded in `package.json` and `pnpm-lock.yaml`. No CDN or Fontshare stylesheet was added. Fontshare was optional in the request; the existing locally hosted variable Manrope face is declared as `BriefReady Particle` (weight range 200–800) and sampled at 700 after the engine awaits `document.fonts.load()`/`document.fonts.ready`. Its existing OFL file remains under `public/fonts/`.

## Particle source and TypeScript boundary

The supplied `src/components/particle-type-engine.ts` is retained without altering its physics, constants, bucket counts, sampling thresholds, curves or per-particle seeds. The React wrapper and page CSS are adapted for the current host, local font and accessibility.

The supplied source assumes ordinary array-index typing, while this repository also enables `noUncheckedIndexedAccess`. To avoid editing the supplied engine or weakening the rest of the app:

- `tsconfig.json` retains the app's strict indexed-access checks, adds React JSX support and excludes that single engine file from its compilation pass.
- `tsconfig.particles.json` independently typechecks the original engine with strict mode retained and `noUncheckedIndexedAccess:false`, matching its supplied indexing assumptions.
- `pnpm typecheck`, `pnpm lint`, and production builds run **both** passes. This is not an unchecked/transpile-only engine or a `ts-nocheck` suppression.
- The relative Vite import `./particle-type-engine?galaxy`, the typed declaration bridge and `particle-type-api.d.ts` keep the two compilation boundaries separate. No eval, runtime TypeScript loader or remote script is introduced.

The three requested principal files live side by side: `ParticleType.tsx`, `particle-type.css`, `particle-type-engine.ts`. Additional host/heading modules integrate them into the existing non-React application.

## Numeric look retained

- One-line text; requested font-size `clamp(3rem, 13cqw, 9rem)`, fitted to 92% of the measured container.
- Alpha > 40 sampled every 2px; stride cap `clamp(900, width*height/90, 5200)`.
- Particle size 1.3px, alpha-weight scaling; small particles use the supplied square fast path.
- Spiral: gather 3000ms, stagger 900ms, scatter 300, original ease/seed/depth formulas.
- Repulsion: radius 170px and displacement 36px with squared falloff.
- Burst strength 2; the supplied radius formula yields approximately 231.5px; spring 18, damping 7.5.
- Idle drift 1.6 × depth; 12 tone and 8 fade buckets.
- Supplied glow formula `(3 + size * 1.5) * dpr` is unchanged (4.95px at size 1.3 before backing-store scaling).
- Canvas follows its actual measured container, caps DPR at 2 and re-samples on resize. The reference dimensions are not component dimensions.

## Accessibility and lifecycle

- Reduced motion: settled particles, no intro/drift/repel/burst, static headings and no Pixel Trail. Preference changes are followed live.
- The supplied engine's IntersectionObserver pauses scheduling when the hero is off-screen. Native browser rAF suspension applies to background tabs. The host does not destroy/replay the intro just because a tab becomes hidden.
- All observers, listeners, React roots, particle handles and cursor hooks are disposed on the host's teardown.
- Native cursors, controls, links, text selection and keyboard focus remain intact. No native cursor replacement is added.
- Native FAQ summaries work with Space and Enter; no custom role/button keyboard emulation.
- Heading animation preserves semantic heading elements and accessible names. Future headings containing interactive descendants are intentionally left intact rather than stripping those controls; none of the current tested headings require this safeguard.
- Public-route tests that previously compared split heading `textContent` now compare the accessible name; literal text is visually split by the required library. Focus and page-content assertions remain.

## Executed verification

| Check | Actual result |
|---|---|
| Approved dependency installation | PASS; a new local node_modules directory was created, preserving the previous shared symlink separately |
| Offline frozen reinstall | PASS: `pnpm install --frozen-lockfile --ignore-scripts --offline` |
| Both TypeScript passes | PASS |
| Unit/property suite | **190 tests / 25 files PASS**, including 8 new particle/contract tests and 14 prior cursor tests |
| Judging production build | PASS |
| Static public-site/build security checks | PASS, scoped source/build assertions only |
| Dedicated built-site motion harness | **20 records PASS**, including 5 axe scans |
| Existing built workspace regression harness | **56 records PASS**, including 26 axe scans |
| Existing built public-page regression harness | **19 records PASS**, including 7 axe scans |
| Total recorded browser checks | **95 records; 38 axe scans with zero detected violations** |
| Physical keyboard spot check | FAQ Space, Tab and Enter performed through supplied browser; focus outline/answer observed |
| Playwright | BLOCKED before assertions, exit 2: authorised existing-browser CDP endpoint absent. Four motion E2E tests supplied, not claimed executed |

Notable real-browser observations (illustrations, not benchmark scores):

- Initial measured hero had 3,784 actual sampled particles at 1,019 × 341 CSS px.
- Dynamic h6 spring was measured going from positive y into an overshoot of about **−11.4px**.
- Click burst expanded the observed particle footprint from **131px** to **290px** tall in that run.
- Global pause produced identical canvas hashes 200ms apart; initial/live reduced-motion integration also stayed static under pointer input.
- No runtime errors, CSP violations or external asset requests were recorded in the dedicated fixture.
- No horizontal document overflow in checks at 375, 768 and 1440px.

Both complete and incremental patches are independently applied/staged against their intended baselines and byte-compared. The cumulative patched checkout also passes typecheck, all 190 tests and the production build.

During final dependency pinning, an offline policy/metadata lookup initially failed. A normal frozen install then passed, followed by a final offline frozen pass (`frozen-install-final.log`). Earlier failed attempts are retained in verification logs rather than represented as passes; no dependency versions were loosened.

Actual supplied-browser DPR was 1. The exact reference-size DPR-2 backing store (1968 × 968) and offscreen/teardown/font-await logic were tested with controlled engine fixtures. Reduced-motion initial/live browser cases use an explicit pre-bootstrap MediaQueryList fixture, **not a claim of changing the user's OS setting**. Native browser preference eligibility is separately real in the ordinary page.

Axe retains incomplete/manual-review contrast entries for some existing decorative/build-label content. Zero detected violations is not a WCAG certification. Real screen-reader validation, complete keyboard/device-matrix testing, deployed-host verification, corpus evaluation, and pitch-deck review remain open.

Build warnings remain for a large JavaScript chunk and the dependency's Next-style `use client` directive being irrelevant to this Vite build. No CSP was weakened to hide these warnings. No dependency advisory database or penetration test was run.

## Reproduce in an already-authorised browser

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build:judging
pnpm check:security
python3 tests/manual/site-motion/serve.py
```

Open `http://localhost:4211/__motion/` and click **Run motion checks**. This is a local QA-only server, not an application backend or deployment configuration. It saves a report in `evidence/site-motion/browser.json`. It injects a clearly marked local media fixture only for the QA subject URLs; deployed artifacts do not include it. Existing public/workspace harnesses remain under `tests/manual/public-site/`.

Run `pnpm test:e2e` on an authorised CI runner or with an authorised connection endpoint for an existing browser. No extra browser was installed/launched here, and CI flags were not changed to bypass that rule.

## Unchanged product boundaries

This update does not fix the pending Ashwin engine contract, enable OCR, add authentication, persist projects or introduce a backend. The ledger/mapping screens still disclose unavailable integration rather than inventing certainty. Manual draft edits remain distinct from verified source evidence and readiness.

Earlier handoffs and evidence folders describe earlier steps. This document and the accompanying site-motion verification are the latest state; old test totals are historical, not the current suite total.
