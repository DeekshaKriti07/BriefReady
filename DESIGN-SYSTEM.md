# BriefReady — Design System

This documents the tokens and patterns actually implemented in `src/ui/rebuild.css` and
`src/ui/workspace.css` for the core workspace (`body[data-build="core"]`). It is a description of
what exists, not an aspirational spec — update it when the CSS changes, not the other way around.

## 1. Design principle

BriefReady's visual language exists to support one message: **this tool is calm, evidence-based,
and trustworthy** — the opposite of a flashy AI demo. Every surface in the core workspace should
read as a quiet, premium "brand kit" rather than a dashboard or a sales page. Decorative motion is
confined to the public/marketing entry point and must never compete with the workspace for a
user's attention.

## 2. Color tokens

Defined on `body[data-build="core"]`:

| Token | Value | Role |
|---|---|---|
| `--violet` | `#3b354b` | Primary ink / heading color |
| `--wine` | `#452631` | Accent, primary button fill, focus outline |
| `--pink` | `#d9b2bb` | Dusty rose — conflict/missing status surfaces |
| `--peach` | `#eebfa6` | Coral/peach — unclear status surfaces, button text |
| `--mint` | `#daebdf` | Sage/mint — base background, confirmed status surfaces |
| `--pear` | `#dee5b3` | Chartreuse accent (reserved) |
| `--paper` | `#f7f0eb` | Cream/oat — card and panel surfaces |
| `--line` | `#45263138` (translucent wine) | Hairline borders between sections |
| `--muted` | `#574657` (or `var(--violet)`) | Secondary/muted text |

Semantic aliases used throughout the workspace CSS (so status colors can be retuned in one place):
`--bg`, `--surface`, `--ink`, `--sage`, `--rose`, `--oat` all resolve to the palette above.

**Status mapping:**
- `.confirmed` → sage/mint surface
- `.unclear` → peach/oat surface
- `.missing` → pink/rose surface

All three currently render with the same `--ink` text color; if contrast auditing (tracked as an
open item) finds any combination below WCAG AA, adjust the surface tone rather than the shared ink
color, to keep the system consistent.

## 3. Typography

- **Headings (`h1`–`h3`, `.guide h3`):** `Georgia, "Times New Roman", serif` — deliberately
  editorial, not a system sans. `h1` at 52px/1.08 line-height/-1.8px tracking on desktop, scaling
  down to 39px on narrow viewports.
- **Body / UI text:** `"BriefReady Sans"` (Manrope, vendored under `public/fonts/`), falling back
  to Arial. Base size 14px, line-height 1.7 for readability in dense evidence/diagnostic lists.
- **Microcopy** (eyebrows, pills, badges, status labels): 10–12px, letter-spacing 1–2px, weight
  650–700 — used consistently for anything functioning as a label rather than prose.

This serif-heading / sans-body pairing is the intended "premium brand kit" signature — keep it
even when adding new screens.

## 4. Shape & elevation

- **Corner radius:** `--radius: 16px` for cards/panels (`.diagnostic`, `.question`,
  `.readiness-banner`, `.brief-area`); smaller 6–7px radius for inline controls (buttons, pills,
  text inputs) to keep a clear size hierarchy.
- **Shadow:** `--shadow: 0 10px 35px #45263108` — a very soft, low-opacity wine-tinted shadow,
  used on elevated cards (`.diagnostic`), never a hard drop shadow.
- **Borders:** a single consistent hairline (`--line`, translucent wine at ~22% opacity) separates
  sections instead of heavier borders — this is what keeps the layout feeling light despite dense
  information.

## 5. Layout

- Workspace body is a two-column grid: `minmax(0,1fr) 300px` — primary request/editor panel plus a
  fixed-width guidance rail (`.guide`). Collapses to a single column under 620px.
- Content max-width 1240px, centered, with generous horizontal padding (40px desktop, down to
  18px on mobile) — consistent with the "generous negative space" brief.
- Status badges, pills, and the priority indicator all share one visual grammar (border + radius +
  small-caps letter-spacing) so a user can recognize "this is metadata" anywhere in the product
  without re-learning a pattern per screen.

## 6. Motion

- `prefers-reduced-motion: reduce` is honored globally (`* { scroll-behavior: auto }` under that
  media query) in the core workspace.
- The core workspace itself has **no decorative motion** — animation is confined to the separate
  public/marketing entry (`src/components/*`). Any new workspace feature should default to no
  animation unless it communicates a state change (e.g., a brief save confirmation).

## 7. Accessibility baked into the system

- Visible focus ring everywhere: `:focus-visible { outline: 3px solid var(--wine); outline-offset:
  5px }` — never suppressed.
- A skip-to-content link (`.skip`) that is off-screen until focused.
- Minimum 44px touch targets on interactive controls inside diagnostic/question cards
  (`.position-button`, `.read-ack`, `.trace summary`).
- Status is never conveyed by color alone in the underlying markup — pair any new status indicator
  with a text label or icon, not just a background tint, since the audit still has a full
  contrast/screen-reader pass as an open item.

## 8. Using this system for new screens

1. Reuse the existing semantic tokens (`--surface`, `--ink`, `--line`, `--radius`, `--shadow`) —
   do not introduce new hex values directly in a component's CSS.
2. New status types should map onto the existing sage/peach/rose triad rather than inventing a
   fourth hue, to keep the "calm, limited palette" feel intact.
3. New cards get `border-radius: var(--radius)`, `box-shadow: var(--shadow)`, `border: 1px solid
   var(--line)` — this three-line combination is the system's signature card treatment.
4. Headings get the serif stack; everything else gets the sans stack. Don't mix within one
   component.
