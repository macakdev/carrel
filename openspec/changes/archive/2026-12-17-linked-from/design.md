# Design

## Context

`buildDocIndex` (`src/core/doc-index.ts`) already holds `links.incoming` (target → linking docs, Markdown links and ID references together, self links and broken links dropped) and `createIdIndex` (`src/server/id-index.ts`) shares it for five seconds. The index keeps no text, so a context line must be read from the linking document. `/api/doc` builds the index only when the document holds an ID. Board Doc.LinkedFrom (Reader.dc.html) draws the section as the last child of the article: label "Linked from 2 docs", then per entry a bold title and a muted line `path · “…context…”` with the reference text emphasised. See proposal.md for why.

## Goals / Non-Goals

**Goals:**
- Backlinks with context from the existing index, no second parser.
- The document paints without waiting for the index (AD-18).

**Non-Goals:**
- Live update (`live-reload`), a graph, outline-panel counts, search.

## Decisions

- **Context is computed per request from the linking sources.** `src/core/backlinks.ts` exports `contextOf(source, docPath, targetPath, defsOfTarget)`: it parses the linking source with markdown-it, finds the first inline token that holds a link resolving to the target or an ID the target defines, takes that block's plain text, cuts about 60 characters either side of the reference, and returns `{ before, text, after }` (with `…` where cut). Only the few linking documents are read, never the folder. Alternative: store a snippet per edge in the index. Rejected: it grows the index (10,000 files, AD-17) for text most documents never show.
- **Context is structured, not HTML.** The UI builds the line with text nodes and a `<mark>`-like `<strong>`, so hostile text in the linking doc cannot become markup. Alternative: send sanitized HTML. Rejected: a second sanitizer path for three strings.
- **Three response modes on `/api/doc`.** Default: document plus `linkedFrom` (what the brief and API users get). `linked=0`: document only, and the index is built only if the document holds an ID reference (as today). `linked=only`: `{ path, linkedFrom }`. The UI uses `linked=0` for first paint and `linked=only` right after. Alternative: a separate `/api/linked` route. Rejected: the brief names `/api/doc`, and one path jail check path stays in one place.
- **Section is a component beside the article.** `Doc.tsx` keeps `<article data-testid="doc">` for the rendered HTML and renders `<LinkedFrom>` as a sibling inside a fragment, styled to the article's measure in `doc.css`. Nothing is added to the sanitized HTML. The section shows nothing until the list arrives (no "none" flash); a failed request shows nothing.
- **Entry order is tree order** (the order of the paths `scan` gives), which the index already follows through the `Set` insertion order of `incoming`; the route sorts by that order explicitly so the output does not depend on read concurrency.
- **Real-product fixture is this repo's `product/`.** It is copied with `cp`, never edited; the copy is plain Markdown. The test counts documents with a backlink whose path is not `00-Map.md`.

## Risks / Trade-offs

- [Many linking docs for one target (a map linking to everything) read many files] → entries are capped at 50 in the response, with the full count in `linkedFromTotal`; the section says "Linked from 120 docs" and lists 50. Tree order decides which.
- [The 5 s index cache shows a stale list after an edit] → accepted until `live-reload`; the criterion for it belongs to that change.
- [First-paint timing on 10,000 files] → the document request never waits for the index; measured values below.

## Agent decisions

- Outline-panel counts ("Links out 2 · linked from 2", IN-020) are not built. Why: the brief's scope is the section and the API. Not taken: adding a count prop through Shell and Outline.
- Cap of 50 entries with `linkedFromTotal`. Why: keeps the response and the file reads bounded on a 10,000-file folder. Not taken: unbounded list.
- Context cut at about 60 characters each side. Why: the board shows one line per entry. Not taken: the whole paragraph.
- Gate G3 answered by the owner: `e2e/fixtures/real-product/` is this repo's `product/` copy with one edit, an index of links to every tab in its `README.md`, because the unedited folder has no Markdown links and only 3 docs define IDs. Not taken: lowering the criterion to 3, or another folder.
- `linked=0` / `linked=only` query modes instead of a new route. Why: the brief says `/api/doc` returns backlinks. Not taken: `/api/linked`.

## Measured values

`scripts/gen-fixture.mjs --files 10000`, a document without IDs, fresh server per run, median of 5, request time of `/api/doc` on the machine of this run:

| Request | Median |
| --- | --- |
| `linked=0` (document only, what the first paint waits for) | 13 ms |
| `linked=only` right after, cold index (what fills the section) | 1153 ms |
| default (document and list in one request) | 1167 ms |

The document no longer waits about 1.15 s for the index. A document that holds an ID still builds the index for its render (as before this change), so for those the first paint is not faster.

## Evidence

- e2e/screenshots/linked-from.png: doc B with "Linked from 2 docs", two entries (bold title, muted `path · “context”` with the reference text emphasised), top rule and column aligned with the article; matches Doc.LinkedFrom. Deviations from the board: the empty-state text and the aside's "Links out · linked from" counts are not drawn or not built (see Agent decisions); the board's context line is clipped at 60 characters per side, the same as built.

## Verification

Archive and verify later (Delivery › Protocol › Verifications): the owner checks on a real `product/` folder that Linked from shows useful entries (IDs included). Automatic checks: `pnpm run ci`; screenshot against Doc.LinkedFrom.

## Requirement mapping

- R-007 criterion 1 (B linked from A1 and A2, clickable list with context, clear text when none) → requirements "Backlinks in the doc API" and "Linked-from section".
- R-007 criterion 2 (at least 10 real-product docs show an entry from a doc other than the map) → requirement "Real-folder coverage".
- R-007 criterion 3 (live update) → `live-reload`, not this change.
- R-007 criterion 4 (spike decision) → done; applied by "Document first, section after" (AD-18).
- R-013 "IDs count in Linked from" → scenario "ID reference counts".

## Gate

**G3 Real data (resolved: option 3, the owner chose to add links to the fixture copy; the README of the copy now indexes all tabs):** the fixture `e2e/fixtures/real-product/` copied from this repo's `product/` gives only 3 documents with a backlink (02-Requirements, 03.1-Decisions, 06-Roadmap); no doc links to another by Markdown link and only those three define IDs. The criterion "at least 10 docs" cannot hold on it. Measured with the built index: `node` over `buildDocIndex`. Options: (1) the owner names another real `product/` folder to copy into the fixtures (G3), (2) the criterion drops to what this folder has (scope change, R-007), (3) add links to this repo's docs (not a real folder). Recommended: 1.

## Cost

- forecast: M · sonnet · inline · visible · $1.70 · 6.8M tok (pooled n=5)
- actual: $2.12 · 9.0M tok · inline · sonnet×1 · workers 0 · reviewers 1 · calls 66 · end ctx 183k
- variance: +25 % (ok)
- category: –
- reason: –
