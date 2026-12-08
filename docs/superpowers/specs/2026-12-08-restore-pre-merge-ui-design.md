# Restore the Pre-Merge UI — Design

## Intent

Restore the visual interface that existed on `main` at commit `166bece` while retaining the production, intelligence, evidence, persistence, export, and accessibility behavior now present at `ae42176`.

## Goals

- Treat `166bece` as the visual source of truth for the app shell, hierarchy, spacing, typography, buttons, panels, and responsive presentation.
- Preserve all current user-visible capabilities and current domain behavior.
- Fit controls introduced after `166bece` into the pre-merge visual language instead of redesigning the application.
- Keep keyboard navigation, evidence review safeguards, verified provenance, conflict handling, persistence, exports, and worker recovery intact.

## Non-goals

- Reverting the feature merge or restoring old business logic.
- Introducing a new theme, new visual concepts, or a legacy/current theme toggle.
- Removing current functionality merely because its control did not exist in the old interface.
- Refactoring unrelated engine, extraction, contract, or backend code.

## Constraints

- Functional selectors and accessibility semantics used by the current automated tests must remain stable unless a test is deliberately updated to assert the restored presentation.
- The current 50,000-character limits, source eligibility rules, storage safeguards, and worker states remain authoritative.
- Any newly required UI must use existing pre-merge component patterns: text buttons, secondary buttons, compact labels, inline status text, and the established panel structure.

## Approaches considered

1. **Targeted visual restoration (selected).** Restore the pre-merge presentation and markup patterns while retaining current feature bindings and state. This keeps functionality and limits risk.
2. **Full revert to `166bece`.** Produces the old screen exactly, but deletes subsequent production features and safeguards. Rejected.
3. **Legacy-theme toggle.** Keeps both interfaces, but adds duplicate CSS paths and long-term maintenance burden. Rejected.

## Implementation shape

- Compare each changed UI module against `166bece` and classify every difference as visual, functional, or mixed.
- Restore visual-only differences directly from `166bece`.
- For mixed modules, retain current event/state logic and render new controls using the old layout and classes.
- Add focused visual/DOM regression assertions before changing production UI code.
- Verify focused tests, the full unit/property suite, production build, and the complete Playwright suite.

## Success criteria

- The primary workspace visually matches the pre-merge `main` interface in desktop and responsive layouts.
- Every feature available at `ae42176` remains operable by mouse and keyboard.
- No current evidence, conflict, persistence, export, extraction, or intelligence safeguard is weakened.
- Full repository verification and Playwright tests pass from a clean working tree.
