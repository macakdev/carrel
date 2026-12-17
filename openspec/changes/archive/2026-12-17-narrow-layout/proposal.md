# Proposal

## Why

Carrel is often opened in a narrow window beside a terminal. The fixed three-zone layout (17.5 rem tree, reading column, 12.5 rem outline) leaves the document too little room there (R-011).

## What Changes

- Below 800 px the tree and the outline fold behind two buttons in the header, "Files" and "On this page". Each button opens its panel as an overlay over the document.
- The reading measure of the document is unchanged; the document takes the full width of the window.
- At 800 px and above the three zones return, and widening the window restores the panels without a reload.
- The overlays are keyboard accessible: the buttons report `aria-expanded`, Escape closes an open overlay and returns focus to its button, and choosing a file or heading closes it.

## Out of scope

- Other breakpoints, search and tab reuse.

## Capabilities

### New Capabilities
- `narrow-layout`: how the shell folds the tree and outline behind buttons and overlays below 800 px and restores them above.

### Modified Capabilities

None. The requirements of `file-tree` and `outline-panel` hold unchanged at 800 px and above.

## Impact

- Code: `src/ui/Shell.tsx`, `src/ui/shell.css` (a new `src/ui/Panels.ts` only if the toggle logic outgrows the shell).
- Requirement R-011, decision AD-09 (Playwright for UI and screenshots), board Reader.Narrow.
- Tests: a new `e2e/narrow-layout.spec.ts` with screenshots at 799 and 800 px. No new dependency, no network, no change to served files.
