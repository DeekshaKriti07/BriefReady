# BriefReady — selected-design rebuild

## Current revision — cinematic landing + legacy UI removal

The screenshot's old navy scanner has been **deleted**, not hidden. Its markup, renderer, example data and CSS are removed from active source. The old grey/navy theme entrypoints and old hero/CTA templates have also been removed; functional workspace geometry now uses selected-design tokens in `workspace.css`. The former build badge, its module and its obsolete test are deleted. Stale prior-design handoffs, archive manifest and the superseded motion harness are also removed. Editor source colours and the particle fallback now use the selected palette.

The homepage now has a bounded, offscreen-sleeping SVG camera/layer animation, desktop scroll-led chapters, explicit spring-animated heading lines, semantic CTA anchors, corrected mobile-menu dismissal and route scroll/focus handling. This remains SVG/CSS/React Spring, not Three.js. Folder artwork is operated through an explicit accessible host control rather than exposing the source's nested button roles.

Latest checks: **202 unit tests across 26 files; 56 DOM/real-worker browser checks; TypeScript, production build, static security checks and the source-reachability cleanup check passed.** Five old scanner markers were verified absent from the production JavaScript. Production workspace top and bottom were visually inspected in the supplied browser; the old scanner is absent. Widths checked: 320, 375, 768, 1280, 3840 CSS px. Not a full E2E/accessibility/4K-performance certification.

## Open the actual app

Use the **BriefReady — rebuilt production preview** live preview in this conversation.

Routes:
- `/` — automatic fullscreen particle opening, then the scroll story.
- `/start` — separate Get Started entry page; no sign-in or account.
- `/workspace` — the real existing editor, rule packs and briefing workflow.
- `/about`, `/help`, `/privacy`, `/terms` — retained product information.

The implementation is in `/home/user/briefready-rebuild`. The original `/home/user/briefready-ui-completion` checkout was left intact. This is not a deployment or a push.

## Implemented

- Six-colour E+P palette: smoked violet, oxblood, dusty pink, peach, glacial mint and pear. Locally hosted Manrope, with Georgia editorial accents.
- Supplied particle engine in a fullscreen automatic opening: violet → pink, glow off. Original engine bytes preserved. It exits automatically; no replay/play/skip controls were added.
- Wipe Down on major headings, selective Bounce Up on an accent, static body/navigation/workspace text. Spring Text Engine 0.1.5 and existing React Spring only. Editorial emphasis retained inside animated headings.
- PillNav fill/rolling-label CSS adaptation, real mobile menu and Escape dismissal; this is not the original full spring/glide solver.
- SpecularButton supplied shader adaptation, explicit button names, CSS fallback, reduced-motion handling and offscreen scheduling.
- Current upstream React Bits Folder in solid mode, themed and wrapped with explicit sample-document controls. It is clearly labelled illustrative, not a representation of imported user files. Its licence and original TS/CSS are retained.
- Original SVG ribbon/document artwork and bracket-based icon vocabulary, including a new matching favicon. No Lucide icons, people, customer logos, fabricated testimonials, adoption figures or promotional performance metrics.
- Persistent in-tab workspace navigation. The editor/worker are not reinitialised when moving between pages.
- Original rule packs, editor, reviewed imports/inbox, findings, client questions, declarations, replies, structured draft, ledger, scope changes, copy/JSON/print code retained. No authentication or backend was added.

## Important limits

**Three.js is not installed and was not added**, following the explicit no-new-dependencies answer. There are no Three.js scenes in this build. The artwork is local SVG/CSS, not a substitute renderer represented as Three.js. Vector art is resolution independent, but the build is **not certified native-4K imagery or 4K/60fps performance**. A 3840 CSS-pixel layout check is not such a certification.

Live Wire remains pending the original supplied source. Dock, Crosshair, GlideSelect, FolderFloat, AnimatedList, MagicBento, CreateCommunity, MorphingButton and further Watermelon/Kokonut ports are not claimed as implemented. Missing sources/dependencies were not silently replaced.

No automatic cloud saving. Reloading or closing the app can lose work. The product pages disclose the rule packs' AI-drafted/unvalidated status and hosting-network limits.

## Checks actually run

- TypeScript checks, including the separate original-particle-engine configuration: passed.
- Vitest: **202 tests passed across 26 files**. The prior particle colour/glow expectations were updated to the newly approved settings; Wipe Down settings and new routes have assertions.
- Browser DOM + real local worker harness: **56 checks passed**. Covers the example analysis, quote presence, budget/manual-edit disclosures, questions, ledger, scope changes, declaration-gated reply, append behavior, route preservation, separate entry, story tabs, Folder selection, FAQ, motion toggle, mobile menu and Escape dismissal.
- Widths checked in actual browser iframes: **320, 375, 768, 1280 and 3840 CSS px**, across story, entry and workspace; no page-level horizontal overflow reported.
- Production preview: manually loaded the actual workspace, clicked Try Example 1 and Clarify request; real worker returned `1 of 7 decisions settled, 14%. BLOCKED.`
- Production Vite build: passed. Build retains warnings about large chunks and client directives; no performance guarantee is made.
- Existing public-site static/build security assertions: passed. These are source assertions, not a penetration test.
- 17 core/rule files compared byte-for-byte with the original checkout: unchanged. Package manifest and lockfile unchanged. Particle engine SHA256: `7bd409ff16ef5db3e116ae09f0f2d4c771e5b2927109030211a5490f426899f8`.

Not run: full Playwright E2E suite, real screen reader audit, browser-emulated system reduced motion, production-host security verification, GPU/4K performance testing, every import format in the rebuilt browser UI or system print-dialog testing. Existing unit tests cover extraction/export logic. Playwright specs were updated for the new route/motion hierarchy but were not executed here. No second browser was installed or launched.

Harness source: `tests/manual/rebuild/`. Build/test logs are included under `evidence/`. The harness uses synthetic text only; it is not shipped in the production build.

## Run safely on your computer

Use **BriefReady-repo-package.zip** and follow its **REPLACE-OLD-UI.md**. It includes complete source (including .github), not Git history, dependencies or compiled output. Extract outside the existing repo. The helper defaults to a dry run; explicit --apply backs up the current working files before fully replacing managed repo content, so deleted old UI cannot survive an overlay. .git, local environment files, IDE settings and node_modules are preserved. Review the full diff before staging or pushing. No automatic push, reset or force push is provided.

Use Node 24 / pnpm as specified in package.json. Run frozen-lockfile install, typecheck, tests and build locally; dependencies and dist are not in the ZIP.

## Third-party source

React Bits Folder is MIT + Commons Clause, © 2026 David Haz. Application/website use is allowed subject to that licence; do not extract and redistribute it as a standalone component or component pack. See `public/THIRD-PARTY-NOTICES.txt` and `vendor-source/react-bits/LICENSE.md`.
