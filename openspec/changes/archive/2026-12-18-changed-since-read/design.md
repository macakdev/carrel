# Design: changed-since-read

## Context

See proposal.md (Why). Board Reader.Changed (variant A, AD-35). Today `/api/<folder>/tree` (`treeRoute` in `src/server/routes/tree.ts`) returns `{ name, paths }`; `Shell.tsx` fetches it and refetches on a live `change` with `tree` set; `Tree.tsx` has an empty `.changed-slot` in each file row; `Doc.tsx` renders the server's sanitized HTML and enhances it (`enhance` in `src/ui/rich.ts`); `Folders.tsx` has the dropdown. `/api/doc` returns `mtime` as `stat.mtimeMs`. Gates: G2 no dependency, G5 nothing leaves the browser and nothing is written into a served folder.

## Goals / Non-Goals

**Goals:** R-019's four criteria on the board's look.
**Non-Goals:** git, word diff, server history, a recent-changes page, a storage cap.

## Decisions

1. **Root id.** `rootIdOf(realPath)` in `src/server/roots.ts`: first 16 hex characters of the SHA-256 of the real path. The brief names the old `rootHash` of `lock.ts`, but `several-folders` removed it; the folder id (URL name) cannot be used because two folders with one name get the same id at different times. `treeRoute` computes it from its base, which is already the real path.
2. **Times in the tree.** `treeRoute` adds `mtimes: number[]` parallel to `paths` (compact for 10,000 files), `stat` with `mtimeMs` in chunks of 64 parallel calls, the same number `/api/doc` reports. A file that vanishes between scan and stat gets 0 and is dropped by the UI mark rule (needs a stored time older than it, so 0 never marks).
3. **Store** (`src/ui/changed-store.ts`). Two IndexedDB object stores keyed `[rootId, path]`: `meta` (`{ mtime, at }`) and `text` (`{ blocks: string[] }`), so the tree reads the meta of one root with a key range and never loads texts. The logic (`createChangedStore(backend)`: `seen(root)`, `read(root, path)`, `write(root, path, rec)`, change listeners) sits over a `Backend` interface (get, put, list by prefix); `idbBackend()` implements it and Vitest uses a memory one. A failing IndexedDB (private mode) degrades to no marks and no highlights, never an error in the page.
4. **Blocks** (`src/ui/block-diff.ts`). `blocksOf(html)` parses the server's sanitized HTML with `DOMParser` (inert) and returns the whitespace-collapsed `textContent` of each top-level child that is not empty. `diffBlocks(before, after)` trims the common prefix and suffix, runs a longest-common-subsequence on the rest (exact text equality), and inside each gap between matches pairs the old and new blocks by position: pairs are `changed` (with the earlier text), surplus new blocks `added`, surplus old blocks `removed` (with the index of the new block they precede). Result: `{ status: ("same"|"added"|"changed")[], before: (string|null)[], removed: { at: number, text: string }[] }`. Pure, no DOM, own code (no diff package).
5. **Marking rule** (`src/ui/changed.ts`). `changedPaths(tree, seen)` returns the paths with a stored record whose `mtime` is smaller than the tree's. Never-opened docs and an empty store give nothing. `Shell` keeps the tree and the `seen` map for the current folder and recomputes on a tree refetch or a store change; `Tree` takes `changed: Set<string>` and renders a dot with `aria-label` in `.changed-slot`.
6. **Doc flow** (`Doc.tsx`). When a doc's HTML arrives, `blocksOf(html)` is computed. The baseline is the in-memory baseline of the same open doc, else the stored record, else none. With no baseline the doc is stored as is and nothing is shown. With a baseline whose blocks differ, `diffBlocks` gives the highlights. With no baseline the store gets `{ mtime, at: now, blocks }`. With a baseline the store only has its mtime moved (`opened`), so the tree mark clears on open while the read text and its time stay; "Mark as read" writes the current blocks. A live reload of the open doc is diffed against that baseline the same way, so the reader sees what an agent just did. The tints are applied to `article.children` in an effect that runs before `enhance`, as classes plus appended nodes built with `textContent`; nothing from the stored text is ever inserted as HTML (AD-03). Index alignment relies on the same top-level children the parser saw.
7. **Summary bar** (`ChangedBar.tsx`, styles in `doc.css`). `role="status"`, text "N changes since you read it", the age of the baseline (`ageLabel`), three count chips (1 added, 1 changed, 1 removed; zero chips omitted), "Next change" (scrolls to the next tinted block after the one reached last, wrapping; focuses nothing so reading is not interrupted) and "Mark as read". Block tints use the board's colours as CSS variables with dark-theme values that pass the AA contrast pinned by `test/theme.test.ts` for text on them.
8. **Dropdown count** (`Folders.tsx`, `folder-list.ts`). `useChangedCounts(folders)` fetches `/api/<id>/tree` for each folder (the current one reuses the shell's), reads the store by `rootId` and shows a count pill when above 0; it refetches on live `change` and store changes. With one folder the button stays as it is.
9. **Tests.** Vitest: `test/block-diff.test.ts` (scenarios and the empty, prefix/suffix, reorder cases), `test/changed-store.test.ts` (keyed by root id, only the owner's records, marking rule), `test/tree-api.test.ts` (fields, `rootId` per folder and stable). Playwright `e2e/changed-since-read.spec.ts`: a fixture copied to a temp folder; open `a.md` and `b.md`, edit `a.md` and `b.md`'s sibling during the test, the dot appears with no reload, opening shows the bar and tints, "Mark as read" clears them, a never-opened file has no dot, and a restart of the server on the same port with a second temp folder shows no marks and then keeps its own history; screenshot against the board.

## Risks / Trade-offs

- [Block alignment between the parsed HTML and the live DOM] -> the tint effect runs before `enhance`, and `blocksOf` reads exactly the top-level children the server wrote; a unit test pins the count for the corpus samples.
- [Large docs make the LCS slow] -> prefix/suffix trimming first; the middle is bounded by the changed region, and a gap above 4,000 by 4,000 blocks falls back to pairing by position.
- [IndexedDB unavailable] -> the store reports empty and ignores writes; nothing is marked.
- [mtime touched without a content change] -> the doc is marked and opens with no bar (no differing block), then the mark clears.

## Migration Plan

New fields only; old pages and API consumers ignore them. Nothing is stored until a doc is opened. Rollback is reverting the commit; the IndexedDB database is left behind harmlessly.

## Requirement mapping

- R-019 "marked until opened" -> Requirement "Changed docs are marked in the tree" (scenarios Edited behind the reader's back, Marked until opened).
- R-019 "highlights added and changed blocks, with a control to dismiss" -> Requirement "Opening a changed doc shows the blocks that differ".
- R-019 "never opened is not marked" -> Requirement "Changed docs are marked in the tree" (scenario First visit).
- R-019 "two folders never mix" -> Requirements "Tree carries root id and modification times" and "Browser keeps what was last read".
- AD-35 dropdown count -> Requirement "Folder dropdown shows changed counts".

## Agent decisions

- Root id is a SHA-256 prefix of the real path, not the `rootHash` of `lock.ts` the brief names: `several-folders` removed `rootHash`, and the URL id repeats across folders. Alternative: the URL id; rejected (breaks "never mix").
- The store logic runs over a small backend interface and Vitest uses a memory backend, because `fake-indexeddb` would be a new dependency (G2); the real IndexedDB is exercised by the Playwright run. Alternative: add the dev dependency; rejected.
- The last-seen text kept is the text of the rendered top-level blocks, not the Markdown source, because the diff is by rendered block (the brief) and `/api/doc` returns HTML.
- Gate G9 (user chose option 1, supersedes the earlier decision): the text record is kept until "Mark as read"; opening a doc only moves the stored mtime (`ChangedStore.opened`), so the tree dot ("changed since you opened it") clears on open while the highlights ("changed since you marked it read") survive navigating away and a reload. Alternative: replace the record on open; rejected by the reviewer (highlights vanished on revisit).
- `mtimes` is a parallel array, not an object per file, to keep the tree answer small at 10,000 files.
- The tree refetches on every watcher batch that names a path (not only when the file set changed), because an edit moves a time and with it a mark; the old array is kept when the file list is equal so the tree is not rebuilt.
- Tints use `data-change` attributes and CSS `::before` labels; the "Before" disclosure is a sibling `details` after the changed block, not a child, so lists and tables stay valid HTML. Block indexes are read before `enhance` (it swaps `pre` for a wrapper at the same index). The folder count pill (`.folder-count`) is shown only with several folders.
- The summary bar wraps its two buttons to a second line at the 84% column width of 1280 px (the board draws 720 px); left as is.

## Measured values

- `/api/<folder>/tree` with 10,000 files and the modification times (stat 64 at a time): 79, 64, 60, 62, 58 ms over five runs, median 62 ms (dist build, local, no network).

## Evidence

- e2e navigation: away to b.md and back, then a page reload, show the same bar (4 changes) and tints with the dot still cleared (e2e/changed-since-read.spec.ts).
- e2e/screenshots/changed-since-read-doc.png: a.md opened after an edit, summary bar (4 changes, 2 added, 1 changed, 1 removed, Next change, Mark as read), changed block amber with Before, added blocks blue, removed line struck through; matches Reader.Changed (the bar's buttons wrap to a second line at this width, noted above).
- e2e/screenshots/changed-since-read-tree.png: tree with the amber dot on a.md only (edited during the run, no reload), b.md open and c.md never opened unmarked; matches the dots of Reader.Changed.

## Verification

V4: the owner uses it for a week after agent runs (after archive): marks and highlights read right on real agent-edited docs; no false marks after a restart.

## For CLAUDE.md

`/api/<folder>/tree` also returns `rootId` (`rootIdOf`, `src/server/roots.ts`) and `mtimes`; the browser history is `src/ui/changed-store.ts` (IndexedDB keyed by root id), the block diff `src/ui/block-diff.ts`.

## Cost

- forecast: M · sonnet · visible · $1.70 · 4.6M tok (project n=5)
- actual: $2.63 · 9.9M tok · wave · sonnet×3 · workers 3 · reviewers 2 · calls 106 · end ctx 144k
- variance: +55 % (over)
- category: gate
- reason: The reviewer raised a blocker that needed the user's answer, so a third worker and a second review were needed to keep the highlights until Mark as read.
