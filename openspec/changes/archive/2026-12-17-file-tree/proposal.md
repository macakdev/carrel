# Proposal: file-tree

## Why

R-003 asks that the folder's Markdown files appear as a tree and that the URL follows the open document. `open-first-doc` built the scan and a page that shows one document; there is no way to see the other files or to link to one. `spike-scale-10k` measured the start path on 10,000 files (scan + parse + link index 932 ms, first doc readable 69 ms) and decided how to build the indexes; R-003 now asks that this holds in the product. This change serves the three R-003 criteria it owns: files listed with folders first (".md/.markdown files are listed, folders first then by name; dot dirs, node_modules and .git are skipped"), "The URL reflects the open doc and Back works", and "On a generated 10,000-file fixture scan + parse + link index is complete and the first doc readable in < 2 s". AD-05 (state in memory) and AD-07 (search index in memory, built off the start path) shape the index module; the board Reader.Main shapes the page.

## What Changes

- `src/core/scan.ts`: keeps the ordering contract (folders first, then by name; `.md` and `.markdown`; dot dirs, `node_modules`, `.git` skipped) and gains tests that pin it, including `.git` and `.markdown`.
- `src/core/doc-index.ts` (new): parse every scanned file with markdown-it `parse()` only and build the link index (outgoing, incoming, ID mentions) in memory, with bounded read concurrency, as the spike decided. Nothing in the UI uses the links yet.
- `GET /api/tree` returns `{ name, paths }`: the folder's name and the Markdown paths in tree order.
- UI: the three-zone shell of Reader.Main (header, tree in the left panel, document in the middle, an empty labelled slot on the right for the outline), an ARIA tree with keyboard support, and history routing: the URL is the document's path, selecting a file pushes a history entry, Back restores the previous document, a reload opens the same document.
- Tests: scan ordering unit tests, `/api/tree` tests, a tree-model unit test, a doc-index unit test, a vitest timing test (scan + parse + link index on a generated 10,000-file folder, median of 5, under 2 s), an e2e that shows the tree, opens a file, checks the URL and Back, and an e2e that measures first doc readable on the 10,000-file folder (median of 5, under 2 s) and that the folder stays byte-identical.

## Out of scope

- Outline (the right slot stays empty and labelled).
- Linked from (the link index exists but is not shown).
- Live reload.
- Narrow layout.
- Search.

## Capabilities

### New Capabilities

- `file-tree`: the folder tree API and ARIA tree, the three-zone shell, URL routing with Back, the in-memory link index and the 10,000-file start-path target.

### Modified Capabilities

- `open-first-doc`: "Page shows the first document" now describes a page with a tree and the document in the shell; the scan requirement is unchanged.

## Impact

- Requirements: R-003 (criteria 1, 2, 3; the spike criterion is owned by `spike-scale-10k`).
- Decisions: AD-05, AD-07.
- Boards: Reader.Main (left tree and middle document; the outline column and Linked from section of the board belong to later changes).
- Code: new `src/core/doc-index.ts`, `src/server/routes/tree.ts`, `src/ui/{Shell,Tree,tree-model,router}.ts(x)` and `src/ui/shell.css`; changed `src/server/routes/index.ts`, `src/ui/{App,Doc}.tsx`, `src/ui/doc.css`; `test/`, `e2e/`. `product/` is not touched.
- Verification: V1 (`pnpm run ci` green with the 10,000-file timing tests), V2 (screenshot compared with Reader.Main).
