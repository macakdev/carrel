# Design: theme-toggle

## Context

See proposal.md (Why). Existing: `src/ui/doc.css` (`:root` light tokens, `@media (prefers-color-scheme: dark)` override, `color-scheme: light dark`), `src/ui/shell.css` (own `:root` tokens, two dark `@media` blocks: tokens and `.banner`), `src/ui/rich.ts` (`systemDark()` and `watchTheme` with `matchMedia` for Mermaid; Shiki uses CSS variables), `src/ui/Shell.tsx` (header with Files button, brand, folder, live dot, outline button), `src/ui/index.html`, `test/theme.test.ts` (parses `doc.css`), `e2e/render-rich.spec.ts` (`emulateMedia`). Board Search.Results draws the moon icon at the right of the header. Gates: G2 no dependency, G5 no network (`localStorage` only), G7 board exists.

## Goals / Non-Goals

**Goals:** a toggle, light default, stored choice, no flash, every surface themed at AA.
**Non-Goals:** a "system" option, per-folder themes, the search field of the same board.

## Decisions

1. **`data-theme` on `<html>`** is the single switch. Light values stay on `:root`; dark values move to `:root[data-theme="dark"]` in both CSS files (the `@media` wrappers are removed, the `.banner` dark rule too). `color-scheme: light` on `:root` and `color-scheme: dark` on the dark selector, so form controls and scrollbars follow.
2. **Inline script in `index.html`** `<head>`: `try { document.documentElement.dataset.theme = localStorage.getItem("carrel-theme") === "dark" ? "dark" : "light" } catch { ...= "light" }`. It runs before the module script and the stylesheet paint. There is no CSP on the page, so inline is allowed.
3. **`src/ui/theme.ts`** exports `getTheme()` (reads the attribute), `setTheme(t)` (sets the attribute, stores in `localStorage` in a try/catch) and `onTheme(cb)` (a `MutationObserver` on the attribute, used by `rich.ts`).
4. **Toggle** in `Shell.tsx`: a `button.theme-toggle` at the right end of the header (`margin-left: auto` on the first of the right-hand items), `aria-label="Dark theme"`, `aria-pressed={theme === "dark"}`, inline SVG moon in light and sun in dark (`aria-hidden`). Preact state mirrors the attribute. In narrow layout it stays visible (icon only, 2.25rem square, focus ring as other buttons).
5. **Mermaid**: `systemDark()` becomes `getTheme() === "dark"`; `watchTheme` subscribes with `onTheme` instead of `matchMedia`, so a switch redraws diagrams from `data-source`.
6. **Tests**: `test/theme.test.ts` takes the dark map from `:root[data-theme="dark"]`; `e2e/render-rich.spec.ts` sets the theme through `localStorage` before load for "dark" (and a dark system emulation to prove it is ignored); `e2e/theme.spec.ts` covers the toggle, reload without flash (`data-theme` read in an init script at `DOMContentLoaded`), the narrow overlay and banner in dark, and a screenshot per theme into `e2e/screenshots/`.

## Risks / Trade-offs

- [`localStorage` unavailable (private mode)] -> light every visit; the toggle still works for the session.
- [Mermaid redraw on every switch] -> only diagrams present, from the stored source; same cost as the old media listener.

## Migration Plan

None. Rollback is reverting the commit.

## Agent decisions

- The toggle uses `aria-pressed` with a fixed name "Dark theme" (a switch whose name does not change). Alternative: a name that flips between "Switch to dark" and "Switch to light"; rejected, state-in-name plus `aria-pressed` double-announces.
- `data-theme` is set to `light` explicitly rather than left absent, so tests and CSS have one attribute value to read.

## Measured values

None (no time target in this change).

## Evidence

- e2e/screenshots/theme-light.png: first visit light with a dark system preference, moon toggle at the right of the header, matches Search.Results header
- e2e/screenshots/theme-dark.png: after the toggle click, dark tokens on header, tree, document and outline, sun icon shown
- e2e/screenshots/render-rich-light.png, render-rich-dark.png: code and Mermaid follow the stored theme (system scheme emulated as the opposite)

## Verification

Nothing the owner verifies after archive.

## For CLAUDE.md

Theme is `data-theme` on `<html>` (set before paint by the inline script in `src/ui/index.html`, stored in `localStorage` `carrel-theme`, API in `src/ui/theme.ts`); dark tokens live under `:root[data-theme="dark"]` in `doc.css` and `shell.css`. `prefers-color-scheme` is not used (AD-25).

## Requirement mapping

| R criterion | Owner | Requirement in this change |
| --- | --- | --- |
| R-015: header toggle with accessible name and state | `theme-toggle` | "Header theme toggle" |
| R-015: first visit light, choice kept and survives reload | `theme-toggle` | "Light by default, the system ignored" |
| R-015: stored theme applied before first paint | `theme-toggle` | "Theme applied before first paint" |
| R-015: documents, code, Mermaid, overlays follow at AA | `theme-toggle` | "Surfaces follow the theme" |
| R-015: system preference no longer followed (R-004) | `theme-toggle` | "Light by default, the system ignored", `render-rich` "Light and dark theme", `file-tree` "Reader shell" |

## Cost

- forecast: M · sonnet · visible · $1.17 · 3.1M tok (project n=7)
- actual: $0.88 · 2.4M tok · wave · sonnet×2 · workers 2 · reviewers 1 · calls 37 · end ctx 83k
- variance: -25 % (ok)
- category: –
- reason: –
