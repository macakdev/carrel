# Design: doc-search

## Context

See proposal.md (Why). Existing: `src/core/doc-index.ts` (`parseDoc`, markdown-it `parse()` without render), `src/core/anchors.ts` (`makeSlugger`, `splitFrontmatter`; heading ids in `render.ts` use the same slugger), `src/server/id-index.ts` (lazy index patched by `watcher.subscribe`, queue of batches), `src/server/routes/index.ts`, `src/ui/Shell.tsx` (header: Files button, brand, folder, Live, outline button, theme toggle), `src/ui/router.ts` (`navigate(path, hash)`), `src/ui/Doc.tsx` (scrolls to `hash` once the document is rendered), `e2e/fixture.ts` (`makeScaleFixture`), `spikes/scale-10k/pipeline.mjs` (MiniSearch fields, boosts, discard + add). Gates: G2 MiniSearch is on the allowed list, G5 no network, G7 boards exist.

## Goals / Non-Goals

**Goals:** a palette that finds by file name, heading and text and opens at the heading; under 300 ms on 10,000 files; the first document not delayed; the index follows live changes; the header as drawn.
**Non-Goals:** fuzzy tuning, history, saved searches, graph view.

## Decisions

1. **One MiniSearch document per Markdown file** (id = path) with fields `path`, `title`, `headings` (joined heading texts) and `text` (joined section texts); boosts `title: 3, headings: 2` as in the spike; `prefix: true`, `combineWith: "AND"`. A per-section index would multiply the entries and the 2.4 s build; the heading to open at is found at query time instead.
2. **Sections are kept beside the index** (`Map<path, SearchDoc>` with `sections: { heading, anchor, text }[]`), made by `extractSearchDoc(path, source)` in `src/core/search-doc.ts`: markdown-it `parse()` (html off), frontmatter split off, the heading texts and anchors from `makeSlugger()` in document order, the text of each inline token appended to the section above it (code fences and HTML left out). The text before the first heading is a section with empty heading and anchor.
3. **Result shaping on the server** (`search(q)` in `src/server/search-index.ts`): MiniSearch gives the top 30 documents with the matched terms (`result.terms`). For each document the first section whose heading contains a matched term gives a `heading` result; otherwise the first section whose text contains one gives a `text` result with a context line (about 120 characters around the match, whitespace collapsed); otherwise the match was in the path or title and the result is `file` with no anchor. The UI groups by kind in the board's order (Files, Headings, In text) and keeps the rank inside a group. Matched words are marked in the UI from the query terms, not sent as HTML.
4. **Build off the start path.** `createSearchIndex(base, watcher?)` starts nothing at creation; `warm()` begins the build and `search()` calls it when needed and awaits it. `createRoutes` calls `warm()` from an unref'd `setTimeout` (a short delay after the server is up), so the first document request is served first. The build reads and extracts files with bounded concurrency (as `buildDocIndex`) and adds them to MiniSearch in chunks of 250 followed by `setImmediate`, so requests are served between chunks.
5. **Live patching.** With a watcher the index subscribes once; each batch queues behind the build and, per path, discards the old entry (if present) and adds the re-read file, or only discards when the read fails. Without a watcher (route tests) the index is built once and stays as built; the apply run checks that the CLI always passes a watcher to `createApp` and says so in a code comment.
6. **Route** `src/server/routes/search.ts`: `GET /` with `q` (trimmed, at most 200 characters; empty gives `{ results: [], docs, ms }`). `ms` is the query time measured on the server; `docs` is the number of indexed documents.
7. **Palette state** in `src/ui/search-state.ts`: `openSearch()`, `closeSearch()`, `useSearchOpen()`; it remembers `document.activeElement` at open and focuses it at close. `src/ui/Search.tsx` renders the dialog (`role="dialog"`, `aria-modal`, input with a label, `role="listbox"` results with `role="option"`, `aria-activedescendant`), registers the global ⌘K / Ctrl+K handler (`preventDefault`), fetches `/api/search` on input (latest answer wins; stale responses are dropped), and on choosing calls `navigate(path, anchor)`. Tab stays on the input (the results are driven by arrows). ⌘/Ctrl+Enter opens `toHref(path)#anchor` in a new tab. Appended to `App.tsx` as one line.
8. **Header** (`Shell.tsx`, `shell.css`): grouped as Reader.Main: left `brand` + `folder`, middle `button.search-field` (magnifier, "Search in <folder>/", `kbd` ⌘K or Ctrl K by platform), right `.header-end` holding `.live` and `.theme-toggle` (and in the narrow layout the outline button before them). The Files button stays first in the narrow layout. The search field shrinks to its icon and the hint below 800 px so Live and the toggle still fit.
9. **Tests.** `test/search-doc.test.ts` (extractor, anchors match the slugger), `test/search-index.test.ts` (build, query kinds, patching on a fake watcher), `test/search-api.test.ts` (route, host check, empty query), `test/search-scale.test.ts` (10,000-file fixture: build off the critical path, median of 5 queries under 300 ms), `e2e/search.spec.ts` (palette by keyboard, click, empty state, focus return, header order, narrow, screenshot `e2e/screenshots/search.png`); `e2e/scale-10k.spec.ts` keeps the first-document check with the warm timer running.

## Risks / Trade-offs

- [Build still takes the thread in chunks of 250 documents] -> each chunk is a few tens of ms; the 2 s first-document test on 10,000 files stays as the guard; the chunk size is the knob.
- [Text of the whole folder lives in memory twice (index and sections)] -> acceptable for documentation folders; AD-05 allows memory; revisit only if a real folder shows a problem.
- [A query before the build ends waits for it] -> the palette shows "Searching…"; the first query on a huge folder can take seconds, later ones are fast.

## Migration Plan

None. Rollback is reverting the commit.

## Agent decisions

- One index document per file, sections beside it, instead of one entry per section. Alternative: per-section entries (direct heading results); rejected for build time and memory on 10,000 files.
- `warm()` is triggered from a short unref'd timer in `createRoutes`, not from the CLI, so every server (tests included) behaves the same and the test process is not kept alive.
- The header search field is a `button`, not an `input`: the board draws a link-like field that opens the palette, and one input (in the dialog) avoids two competing search boxes.
- Search.Empty has no board; it reuses the Search.Results tokens, with the sentence from the brief.
- ⌘/Ctrl+Enter (open in a new tab) is drawn in the board footer and is cheap, so it is included; it opens the plain document URL.

## Measured values

10,000-file fixture, `test/search-scale.test.ts` (index built on the first query, queries: 12.1, 6.2, 10.1, 8.3, 6.3 ms): build 3.3 s in chunks off the start path, query median 8.3 ms (limit 300 ms). `e2e/scale-10k.spec.ts` (first document under 2 s, warm timer running) passes in the full `pnpm run ci`.

## Evidence

- e2e/screenshots/search.png: palette open over the reader, query "folder", two "In text" results with highlighted match, path line, footer with keys and "3 docs searched · 1 ms"; header shows brand, folder, search field with ⌘K, Live and the theme toggle on the right; matches Search.Results.

## Verification

Nothing the owner verifies after archive.

## For CLAUDE.md

Search: `extractSearchDoc` (`src/core/search-doc.ts`) feeds `createSearchIndex` (`src/server/search-index.ts`, MiniSearch, built in chunks after `warm()`, patched per watcher batch); route `GET /api/search`; palette in `src/ui/Search.tsx`, opened by `openSearch()` from `src/ui/search-state.ts`.

## Requirement mapping

| R criterion | Owner | Requirement in this change |
| --- | --- | --- |
| R-010: ⌘K and the header field open the palette, Esc closes and returns focus, keyboard only | `doc-search` | "Search palette", "Header search field" |
| R-010: finds in names, headings and text, path and context line, arrows | `doc-search` | "Search route", "Search palette" |
| R-010: Enter or click opens the document at the heading | `doc-search` | "Search palette" |
| R-010: "No results for “<query>”" | `doc-search` | "Search palette" (No match) |
| R-010: under 300 ms on 10,000 files, median of 5 | `doc-search` | "Query time on the large fixture" |
| R-010: in memory, not blocking the first document, follows live changes, no network | `doc-search` | "Search index in memory" |

## Cost

- forecast: L · sonnet · visible · $6.60 · 25.7M tok (priors)
- actual: $1.51 · 5.1M tok · wave · sonnet×2 · workers 2 · reviewers 1 · calls 62 · end ctx 115k
- variance: -77 % (under)
- category: estimate
- reason: The forecast came from priors for an L change with no project history; the build needed no rework or gate and the spike measurements settled the index design.
