# Design

## Context

`Shell.tsx` renders a CSS grid (`.shell` in `shell.css`): header, `nav` (Tree), `main`, `aside` (Outline). Tree and Outline are self-contained components; the shell already owns the path and the outline entries. Board Reader.Narrow shows a header with a "Files" button, the path and a search link, and the tree as a left overlay with a scrim. See proposal.md for why.

## Goals / Non-Goals

**Goals:**
- One breakpoint (800 px), CSS-driven layout, a small amount of shell state for which overlay is open.
- Keyboard and screen-reader access to the overlays.

**Non-Goals:**
- Search (the board's search icon is not built here), other breakpoints, tab reuse, animation.

## Decisions

- **CSS decides the layout, JS only tracks the open overlay.** A media query `(max-width: 799.98px)` collapses the grid to one column and turns `nav` and `aside` into fixed overlays that are `display: none` unless open. `display: none` keeps closed panels out of the tab order. Alternative: render the panels conditionally from `matchMedia` in JS, rejected because it duplicates the layout rule and flashes on load.
- **Shell state `open: "files" | "outline" | null`.** A `matchMedia` change listener on the same query resets it to `null` when the window widens, so no overlay or scrim survives the return to three zones. Both buttons are always in the DOM and hidden by CSS at 800 px and above.
- **Outline as an overlay, not an inline disclosure.** The board draws "On this page" as an inline `details` under the header; the brief and R-011 say both panels fold behind buttons that open overlays. The brief wins: the outline opens from the right, mirroring the tree. Recorded as a deviation from the board.
- **Close rules.** Escape (focus back to the opening button), scrim click, the same button again, and any click on a link inside the panel (the tree and the outline keep their own handlers; the shell closes on `click` bubbling from `a` elements).
- **Reading measure untouched.** `doc.css` sets the measure on the article; only the shell grid and the `main` padding change, so the article keeps its max width and centers when the window is wider than it.
- **Tokens.** Colors come from the existing CSS variables; the scrim uses a translucent `--text` mix and is checked in both color schemes.

## Risks / Trade-offs

- [The tree's roving tabindex and focus inside a hidden `nav`] → closed panels are `display: none`; on open, focus moves to the panel so keys work at once.
- [Existing e2e tests rely on the three zones at 1440 px] → the media query does not apply there; the suite stays green.
- [Fractional viewport widths] → `799.98px` makes 800 the first wide width and 799 the last narrow one.

## Agent decisions

- Outline opens as an overlay from the right, not the board's inline disclosure. Why: the brief and R-011 require two buttons opening overlays. Not taken: inline `details` as drawn.
- The board's search icon is not built. Why: search is out of scope in the brief.
- Breakpoint query uses `799.98px` rather than `799px`. Why: includes fractional widths just under 800. Not taken: `max-width: 799px`.

## Measured values

None: no performance target in this change.

## Verification

Automatic only: Playwright at 799 and 800 px (V1) and screenshots against Reader.Narrow (V2), both run here. Nothing is left for the user to verify after archive.

## Requirement mapping

- R-011 criterion 1 (below 800 px tree and outline fold behind buttons; 799/800 screenshots) → requirements "Folded panels below 800 px" and "Panel overlays".
- R-011 criterion 2 (panels return when widened) → requirement "Panels return when widened".

## Evidence

- e2e/screenshots/narrow-layout-799.png: folded layout at 799 px, "Files" and "On this page" buttons in the header, document at its normal measure; matches Reader.Narrow except that the outline is a second button (see Agent decisions) and the search icon is not built.
- e2e/screenshots/narrow-layout-800.png: three zones at 800 px (tree, document, outline), no buttons; the existing wide layout.
- e2e/screenshots/narrow-layout-overlay.png: the "Files" overlay open at 799 px, full height under the header, scrim over the document, focus on the current file; matches the overlay drawn in Reader.Narrow.

## Deviations

- Outline opens as an overlay from the right, not as the inline "On this page" disclosure the board draws (brief and R-011 ask for two overlays).
- The search icon of the board is not built (search is out of scope).

## Cost

- forecast: S · sonnet · inline · visible · $1.92 · 7.5M tok (priors)
- actual: $0.88 · 3.1M tok · inline · sonnet×1 · workers 0 · reviewers 1 · calls 32 · end ctx 125k
- variance: -54 % (under)
- category: estimate
- reason: The change was smaller than the priors assumed: one shell component, one CSS block and one e2e spec, with no rework and no gate.
