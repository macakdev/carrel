# Proposal: theme-toggle

## Why

R-015 asks for a light and dark theme chosen by a header toggle, light by default. Today the theme follows `prefers-color-scheme` (R-004, `render-rich` "Light and dark theme", `file-tree` shell requirement) and there is no control. AD-25 replaces "follows the system" with: light by default, a header toggle, the choice kept in the browser, the system preference ignored. This change serves the five R-015 criteria and the board Search.Results (the moon icon in the header).

## What Changes

- `src/ui/index.html`: an inline script sets `data-theme` on `<html>` from `localStorage` (`carrel-theme`) before first paint; absent or invalid means `light`.
- `src/ui/doc.css`, `src/ui/shell.css`: the `@media (prefers-color-scheme: dark)` blocks become `:root[data-theme="dark"]` rules; `color-scheme` follows `data-theme`.
- `src/ui/rich.ts`: Mermaid and the theme watcher read `data-theme` instead of `matchMedia`; diagrams are redrawn when the attribute changes. Shiki already uses CSS variables.
- `src/ui/Shell.tsx` (+ small `src/ui/theme.ts`): a header button with the moon/sun icon, `aria-pressed` (dark on) and an accessible name; click sets the attribute and stores the choice.
- Tests: `test/theme.test.ts` pins AA of both palettes from the new selectors; `e2e/render-rich.spec.ts` sets the theme through the toggle instead of emulating the system scheme; a new `e2e/theme.spec.ts` covers first visit with a dark system preference, persistence across reload with no flash, and overlays.

## Out of scope

- A third "system" option, per-folder themes, search.

## Capabilities

### New Capabilities

- `theme-toggle`: the header toggle, the stored choice, pre-paint application, and the themed surfaces.

### Modified Capabilities

- `render-rich`: "Light and dark theme" no longer follows the system and no longer says there is no toggle.
- `file-tree`: the shell requirement no longer says it follows the system scheme.

## Impact

- Requirements: R-015 (all five criteria), R-004 ("follows the system" replaced).
- Decisions: AD-25, AD-04 (Shiki and Mermaid stay in the browser), AD-03 holds (`localStorage` is a browser setting, no write into the served folder).
- Boards: Search.Results (header toggle only; the search field belongs to another change).
- Code: `src/ui/{index.html,doc.css,shell.css,rich.ts,Shell.tsx,theme.ts}`, `test/theme.test.ts`, `e2e/{render-rich,theme}.spec.ts`.
- Verification: V1 (Playwright in both themes and with a dark system preference, `test/theme.test.ts`), V2 (screenshots of both themes).
