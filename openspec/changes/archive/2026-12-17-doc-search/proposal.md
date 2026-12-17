# Proposal: doc-search

## Why

R-010 asks for a palette that finds a document by file name, heading or text in under 300 ms and opens it at the heading. Today the only way to a document is the tree. AD-05 (state in memory) and AD-17 (the search index is built in the background, off the start path, and patched per changed file) fix how it is built; the spike measured a 2.4 s build and a 6 ms query on 10,000 files. The board Search.Results (and Reader.Main, whose header carries the search field) draws the result. This change serves the six R-010 criteria.

## What Changes

- New `src/core/search-doc.ts`: turns a Markdown source into a search document (path, title, sections with the heading anchor and plain text).
- New `src/server/search-index.ts`: an in-memory MiniSearch index of those documents, built in chunks that yield to the event loop and started in the background after the server is up (or by the first query), patched by watcher batches (discard + add per changed path).
- New `src/server/routes/search.ts` and one line in `src/server/routes/index.ts`: `GET /api/search?q=` returns ranked results (path, title, kind file/heading/text, heading, anchor, context line, timing). GET only, loopback only, like every route.
- New `src/ui/Search.tsx` (+ `src/ui/search.css`, `src/ui/search-state.ts`): the palette dialog (⌘K / Ctrl+K, arrows, Enter or click opens the document at the heading, Esc closes and restores focus, empty state "No results for “<query>”") and one line in `src/ui/App.tsx`.
- `src/ui/Shell.tsx`, `src/ui/shell.css`: the header follows Reader.Main: brand and folder at the left, the search field (placeholder "Search in <folder>/", ⌘K hint) in the middle, the Live indicator and the theme toggle grouped at the right (Live back next to the toggle).
- `minisearch` becomes a runtime dependency (named in gate G2's allowed list).
- Tests: Vitest for the extractor, the index (including patching) and the route, a 10,000-file query timing test; Playwright for the palette by keyboard, the empty state, the header and a screenshot against Search.Results.

## Out of scope

Fuzzy ranking tuning beyond MiniSearch defaults, search history, saved searches, a graph view.

## Capabilities

### New Capabilities

- `doc-search`: the search index, the `/api/search` route, the palette and the header search field.

### Modified Capabilities

None (the header layout is stated in the new capability; existing specs do not fix the position of Live or the toggle).

## Impact

- Requirements: R-010 (all six criteria); R-008 (the index follows live changes).
- Decisions: AD-05, AD-17, AD-25 (toggle stays in the header, next to Live); AD-03 holds (nothing is written); no network.
- Boards: Search.Results, Reader.Main (header).
- Code: `src/core/search-doc.ts`, `src/server/{search-index.ts,routes/search.ts,routes/index.ts}`, `src/ui/{Search.tsx,search-state.ts,search.css,App.tsx,Shell.tsx,shell.css}`, `package.json`, tests under `test/` and `e2e/`.
- Verification: V1 (Vitest, Playwright), V2 (screenshot against Search.Results).
