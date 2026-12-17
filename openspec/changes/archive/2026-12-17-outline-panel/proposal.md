# Proposal: outline-panel

## Why

R-005 asks that a reader sees the structure of a document and can jump within it. Today the right zone of the shell (`<aside aria-label="On this page">`) is an empty placeholder, so a long document gives no overview and no way to reach a section other than scrolling. This change serves the three R-005 criteria it owns: a nested h1-h4 outline where a click scrolls to the heading, the current heading highlighted while scrolling, and no outline when the document has no headings. AD-04 keeps document structure on the server (one place decides heading ids), so the browser only draws and tracks what the server sends.

## What Changes

- `src/core/render.ts`: new `outlineOf(src)` returns the h1-h4 headings of a document as `{ level, text, id }`, with the same ids the render writes (it parses with the same markdown-it instance and its `heading_ids` rule, after removing frontmatter).
- `src/server/routes/doc.ts`: `/api/doc` also returns `outline`.
- UI: `src/ui/Outline.tsx` (new) draws the nested list in the right zone, handles a click (history entry with the hash, scroll to the heading) and highlights the heading that is current by scroll position; `src/ui/Doc.tsx` hands the outline up and `src/ui/Shell.tsx` places the panel; `src/ui/shell.css` styles it after the board Reader.Main. With no headings nothing is rendered, the region is not in the page.
- Tests: unit tests for `outlineOf` and the API field, an e2e on an outline fixture (click scrolls and highlights, scrolling moves the highlight, a document without headings has no outline) with a screenshot compared with Reader.Main.

## Out of scope

- Narrow-layout folding of the outline.
- Keyboard search.
- Live updates of the outline.

## Capabilities

### New Capabilities

- `outline-panel`: outline extraction on the server and the panel in the right zone: nesting, click to scroll, current-heading highlight, hidden without headings.

### Modified Capabilities

None. `/api/doc` gets one more field; its existing requirements (path, html, errors) do not change.

## Impact

- Requirements: R-005 (all three criteria).
- Decisions: AD-04 (structure on the server; no new browser dependency).
- Boards: Reader.Main (the "On this page" column).
- Code: changed `src/core/render.ts`, `src/server/routes/doc.ts`, `src/ui/{Doc.tsx,Shell.tsx,shell.css}`; new `src/ui/Outline.tsx`; `test/`, `e2e/`, `e2e/fixtures/outline/`. `product/` is not touched by the build.
- Verification: V1 (Playwright), V2 (screenshot against Reader.Main).
