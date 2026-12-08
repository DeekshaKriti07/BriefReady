# Security Posture

BriefReady is a static, client-only application with no backend, no API, and no database.
This document states what that does and does not mean for security, with every claim tied to a
check you can reproduce yourself.

## What's true, and how to check it

| Claim | How to verify |
|---|---|
| No outbound network calls from the app | `grep -rn "fetch(\|XMLHttpRequest\|WebSocket" src` → no results |
| No HTML-injection sink on user/source-derived text | `grep -rn "innerHTML\|dangerouslySetInnerHTML\|eval(\|new Function(" src` → no results outside static templates |
| Strict Content-Security-Policy | See `vite.config.ts` / `netlify.toml`: `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`, `connect-src 'self'` |
| Worker boundary is validated, not trusted | `src/worker-bridge/client.ts` parses every payload with Zod (`validateInput`) before it reaches the engine |
| Every settled field has a verifiable source quote | `src/engine/verify.ts`'s `verifiedDiagnostics()` re-checks `source.slice(start,end) === quote.text` at render time, independent of what the engine proposed |
| Bounded resource usage on untrusted files | `src/extract/extract.ts` enforces file-size, pixel-count, page-count, and character caps, plus a time-boxed extraction watchdog |
| No raw binary persistence | `src/ui/storage.ts` — only non-binary session state is written to `localStorage`, capped at 50,000 UTF-16 units |
| Vendored runtime/WASM assets | PDF.js worker and web fonts are served under `'self'`, never fetched from a CDN at runtime |

## What is explicitly out of scope (and why)

Because there is no server, database, or authentication layer, the following categories of risk
**do not apply** to this application as currently built — not because they were checked and
passed, but because the attack surface they describe doesn't exist here:

- Authentication/session/database security — no accounts, no sessions, no database.
- Server/CDN rate limiting and bot controls — no backend has been selected or deployed.
- Deployed response headers, 404 behavior, and TLS configuration for any *specific* hosting
  provider — covered generically by `netlify.toml`, but the live, deployed instance's actual
  headers should be independently checked post-deploy rather than assumed from config alone.

## What is tracked as a genuine open item (not hidden)

- **Dependency-advisory scanning.** No network-based vulnerability audit of third-party packages
  has been performed in this environment. Run `pnpm audit` (or equivalent) in an environment with
  network access before a production release.
- **Formal penetration testing.** `scripts/check-public-site.mjs` runs static source/build
  assertions and is explicitly labeled as such — it is not a substitute for a real penetration
  test, and none has been performed.
- **Screen-reader / full accessibility audit.** Keyboard navigation, focus management, and
  `aria-live` regions are implemented, but a full assistive-technology pass has not yet been
  completed and should be done before claiming WCAG conformance.
- **End-to-end (Playwright) verification.** Currently constrained by the development sandbox's
  restriction on launching a second browser process. Run on an unrestricted CI runner for a
  genuine pass/fail result before relying on it as a release gate.

## Reporting a concern

This is a hackathon/educational project without a dedicated security contact or disclosure
program at this time. If you find an issue, open a repository issue describing it — do not
include exploit payloads or real client data in a public issue.
