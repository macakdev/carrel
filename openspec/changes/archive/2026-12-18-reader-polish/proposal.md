# Proposal: reader-polish

## Why

R-020 asks that the reader matches the boards the owner chose. The owner chose variant A of Reader.Main (AD-32): the three zones stay, and the screen gets what it lacks today: a folder button in the header, file and folder icons in the tree, the doc's path, age and word count above the title (the empty space above the H1 goes), Mermaid in the palette's colours instead of its default purple, and Linked from / Links out counts in the outline. The tab title must read "<doc title> · <folder name>". Building the board also closes the board-gap rows IN-028, IN-032, IN-034, IN-036, IN-037 and IN-042, accepted as built on 2026-12-18. AD-25 (theme toggle) keeps holding: every new surface follows `data-theme`.

## What Changes

- `src/server/routes/doc.ts` (+ a small `src/core/doc-meta.ts`): the doc response gains `title`, `mtime`, `words` and `linksOut`.
- `src/ui/Shell.tsx`: a folder button in the header (the name only, inert until `several-folders`), the doc meta passed to the outline, the tab title.
- `src/ui/Tree.tsx`, `src/ui/shell.css`: file and folder icons, an empty changed-dot slot at the end of each file row.
- `src/ui/Doc.tsx`, `src/ui/doc.css`: path, age and word count above the title; the space above the H1 removed.
- `src/ui/Outline.tsx`: "Linked from N" and "Links out N" under the headings.
- `src/ui/rich.ts`: Mermaid `base` theme with variables read from the palette's CSS variables, redrawn on theme change.
- Tests: Vitest for the new API fields, the age text and the title; a new `e2e/reader-polish.spec.ts` with screenshots at 1280 and 799 px.
- Fonts stay the current stacks (no CDN, Design principle 8); the board's Inter and JetBrains Mono are stand-ins. The reading column stays 65-80 characters (R-004).

## Out of scope

- The features of `render-parity`, `copy-for-agent`, `changed-since-read` and `several-folders` themselves.
- Keyboard previous/next document and Mermaid zoom (the board draws neither).
- Data or behaviour for the slots: changed dots, the folder dropdown and the notes tray are empty slots only.

## Capabilities

### New Capabilities

- `reader-polish`: the folder button, tree icons and dot slot, the doc meta line, outline counts, themed Mermaid and the tab title.

### Modified Capabilities

None.

## Impact

- Requirements: R-020 (all three criteria), R-004 (reading column and Mermaid stay), R-011 (the 799 px overlay stays).
- Decisions: AD-32, AD-25.
- Boards: Reader.Main, Reader.Narrow.
- Code: `src/server/routes/doc.ts`, `src/core/doc-meta.ts`, `src/ui/{Shell,Tree,Doc,Outline}.tsx`, `src/ui/{shell,doc}.css`, `src/ui/rich.ts`, `src/ui/age.ts`, `test/`, `e2e/reader-polish.spec.ts`.
- Verification: V1 (Playwright screenshots at 1280 and 799 px and a title check), V2 (screenshots against the boards, by the reviewer).
