# Falsification Log — Round 3 (Delivery Verifier, Mirror View, Scanline Reveal)

Every invariant in `ROUND3.md` was attacked with a dedicated adversarial fixture or test rather than only testing the happy path.

| Fixture / Test | Invariant targeted | Expected behaviour | Observed behaviour | Date |
|---|---|---|---|---|
| `external-cdn.html` | INV-1 | External `<script src="https://example-evil.test/x.js">` stripped & blocked; never fetched | ✅ stripped (`strippedScripts >= 1`), listed in `blockedExternalRefs`, `script-src 'none'` injected | 2026-12-10 |
| `script-heavy.html` | INV-1 | Inline `fetch()`/`XHR`/`WebSocket`/`sendBeacon` stripped & sandboxed (`allow-same-origin` only) | ✅ all scripts stripped; zero network calls emitted | 2026-12-10 |
| `zip-bomb-ratio.zip` | INV-2 | Rejected before full decompression, stated reason | ✅ rejected: `"Archive rejected: decompressed size exceeds 200MB cap."` | 2026-12-10 |
| `too-many-entries.zip` | INV-2 | Rejected on Central Directory count before decompression | ✅ rejected: `"Archive rejected: entry count (5000) exceeds 2000 limit."` | 2026-12-10 |
| `single-huge-file.zip` | INV-2 | Rejected on per-file byte cap before decompression | ✅ rejected: `"Archive rejected: entry \"huge.html\" exceeds 15MB per-file cap."` | 2026-12-10 |
| `deeply-nested-dirs.zip` | INV-2 | Rejected on path depth limit without deep recursion | ✅ rejected: `"exceeds maximum path depth (12)."` | 2026-12-10 |
| `path-traversal.zip` | INV-3 | Whole archive rejected on `../../escape.html` | ✅ rejected: `"Archive rejected: entry \"../../escape.html\" escapes the virtual root."` | 2026-12-10 |
| `absolute-path-entry.zip` | INV-3 | Whole archive rejected on `/index.html` | ✅ rejected: `"Archive rejected: entry \"/index.html\" uses an absolute path."` | 2026-12-10 |
| `null-byte-name.zip` | INV-3 | Whole archive rejected on `\0` in entry name | ✅ rejected: `"contains a null byte."` | 2026-12-10 |
| `symlink-entry.zip` | INV-3 | Whole archive rejected on Unix symlink entry | ✅ rejected: `"symlink entry \"link.html\" is not permitted."` | 2026-12-10 |
| `nested-dist.zip` | INV-4 | Unambiguously selects `dist/index.html` | ✅ `{ kind: 'selected', path: 'dist/index.html' }` | 2026-12-10 |
| `multiple-index.zip` | INV-4 | Prompts user choice when multiple `index.html` files exist | ✅ `{ kind: 'ambiguous' }`; UI chooser prompts user | 2026-12-10 |
| `no-index-at-all.zip` | INV-4 | Prompts user choice when no `index.html` exists | ✅ `{ kind: 'ambiguous' }` | 2026-12-10 |
| `case-collision.zip` | INV-4 | Flags `Index.html` vs `index.html` as ambiguous | ✅ `{ kind: 'ambiguous' }` | 2026-12-10 |
| `booking-exact-match.zip` | INV-5 | Resolves to `Delivered` with replayable locator | ✅ `✓ Delivered` with selector `#nav-book` | 2026-12-10 |
| `booking-renamed.zip` | INV-5 | Renamed `/reserve` resolves to `Partial, needs human check`, upgrades via Mapping Ledger | ✅ `~ Partial` initially; upgrades to `✓ Delivered` with `mapping-ledger` locator | 2026-12-10 |
| `booking-absent.zip` | INV-5 | Missing feature resolves to `Absent` | ✅ `! Absent` | 2026-12-10 |
| `http://localhost:4173/`, `127.0.0.1`, `169.254.169.254`, `file:///etc/hosts`, redirect loop, `application/octet-stream` | INV-6 | Rejected with explicit reason before navigation | ✅ all blocked with explicit reasons | 2026-12-10 |
| `verifyDeliveryAgainstBrief` | INV-7 | Three states with glyph + word (`✓ Delivered`, `~ Partial`, `! Absent`) | ✅ verified in unit & E2E tests | 2026-12-10 |
| `security.test.ts` + in-memory `ParsedZipArchive` | INV-8 | Zero binary archive bytes written to `localStorage`/`sessionStorage`/`indexedDB` | ✅ enforced by static policy test & in-memory `dispose()` | 2026-12-10 |
| `killed-worker-mid-scan` (`scanline-reveal.test.ts`) | INV-9, INV-10 | Scan head freezes at Page 2 of 5 (40%) and shows error alert; never sweeps to 100% | ✅ `frozen: true`, `reportedProgress: 0.4`, error banner shown | 2026-12-10 |
| `reduced-motion-on` (`scanline-reveal.test.ts`) | INV-11 | Zero canvas frames drawn; static `<progress>` + `aria-live` readout used | ✅ `canvasFramesDrawn === 0` | 2026-12-10 |
| `tab-backgrounded-mid-scan` & `rapid-repeated-imports` (`scanline-reveal.test.ts`) | INV-12, INV-13 | Pauses on `document.hidden`; zero orphaned `requestAnimationFrame` loops after 10 imports | ✅ `getActiveScanlineRafCount() === 0` | 2026-12-10 |
| `verify-reveal-matches-engine-output` (`scanline-reveal.test.ts`) | INV-14 | Revealed text is byte-identical to engine output (quotes, ₹, newlines) | ✅ exact byte match verified | 2026-12-10 |
| `mixed-fidelity-panes` (`delivery-mirror.spec.ts`) | INV-15 | `Anchored` (solid mint) vs `Approximate` (dashed peach) badges visibly distinct | ✅ verified in Chromium E2E (`D1`) | 2026-12-10 |
| `sync-scroll-available` / `sync-scroll-unavailable` (`delivery-mirror.spec.ts`) | INV-16 | Sync scroll enabled only when both panes are `Anchored`, disabled otherwise | ✅ verified in Chromium E2E (`D1`) | 2026-12-10 |
| `map-mode-gating` (`delivery-mirror.spec.ts`) | INV-17 | Map mode visibly disabled with stated reason unless both panes are `Anchored` | ✅ verified in Chromium E2E (`D1`) | 2026-12-10 |
| `no-silent-ledger-writes` (`delivery-verifier.test.ts`) | INV-18 | Ledger entries only created by explicit human action | ✅ verified; `author: 'human'` required | 2026-12-10 |
| `no-mode-bleed` & `pin-mode-blocks-passthrough` (`delivery-mirror.spec.ts`) | INV-19, INV-20 | Browse/Pin/Map mutually exclusive; `#mv-delivery-overlay` blocks passthrough in Pin mode | ✅ verified in Chromium E2E (`D1`) | 2026-12-10 |
| `scroll-tug-of-war` (`mirror.ts`) | INV-21 | Manual scroll cancels/overrides programmatic sync scroll (`lastProgrammaticSyncAt` / `manualOverrideUntil`) | ✅ implemented in `attachAnchoredScroll` | 2026-12-10 |
| `verbatim-change-request-export` (`delivery-verifier.test.ts`, `delivery-mirror.spec.ts`) | INV-22 | Quotes, newlines, non-ASCII exported byte-verbatim in Chat/Markdown/Plain Text | ✅ verified in unit & Chromium E2E (`D1`) | 2026-12-10 |
