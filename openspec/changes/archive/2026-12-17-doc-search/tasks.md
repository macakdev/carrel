# Tasks

Per-task check: `pnpm run check` (ship.ci_task) plus the command named in the task. Full `pnpm run ci` once after the last task. Line ranges are hints. The worktree may need `pnpm install --frozen-lockfile` first. Heavy commands (`pnpm exec vitest run`, `pnpm run build`, `pnpm exec playwright test`) go through a check slot.

## 1. Extractor and index

- [x] 1.1 Add `minisearch` (`^7.2.0`, as in `spikes/scale-10k/package.json`) to `dependencies` in `package.json` with `pnpm add minisearch`; commit the lockfile. Check: `pnpm run check`.
- [x] 1.2 Create `src/core/search-doc.ts`: `extractSearchDoc(relPath, source): SearchDoc` (design decisions 1-2; reuse `splitFrontmatter` and `makeSlugger` from `src/core/anchors.ts`, title rule as `parseDoc` in `src/core/doc-index.ts` about 73-105). Test `test/search-doc.test.ts` (anchors equal the slugger's for repeated headings, code fences left out, text before the first heading). Check: `pnpm run check`, then the test file in a slot.
- [x] 1.3 Create `src/server/search-index.ts`: `createSearchIndex(base, watcher?)` with `warm()` and `search(q)` (decisions 3-5; build pattern of `buildDocIndex`, patch pattern of `watchedIndex` in `src/server/id-index.ts` about 82-125; `scan` from `src/core/scan.ts`). Test `test/search-index.test.ts` (kinds file/heading/text, context line, AND of terms, prefix, patch after a fake watcher batch: changed, added, removed). Check: `pnpm run check`, then the test file in a slot.

## 2. Route

- [x] 2.1 Create `src/server/routes/search.ts` (`searchRoute(index)`, decision 6) and register it in `createRoutes` in `src/server/routes/index.ts` (about 14-27): create the index there, `routes.route("/search", ...)`, and call `warm()` from an unref'd `setTimeout`. Confirm in `src/cli/main.ts` that a watcher is always passed to `createApp`; add the comment from decision 5. Test `test/search-api.test.ts` (shape, empty query, 403 foreign host, 405 non-GET, query over 200 characters trimmed). Check: `pnpm run check`, then the test file in a slot.

## 3. Palette and header

- [x] 3.1 Create `src/ui/search-state.ts` and `src/ui/Search.tsx` and `src/ui/search.css` (decision 7; tokens from `src/ui/shell.css`/`doc.css` `:root`, dark through the same variables; the board is `Search.dc.html`: 640 px dialog, groups Files / Headings / In text, `mark` highlight, footer with keys and "N docs searched · X ms"; `No results for “<query>”` for the empty state); append `<Search />` in `src/ui/App.tsx` (the marked line). Import the CSS where `shell.css` is imported (`src/ui/main.tsx`). Check: `pnpm run check`, then `pnpm run build` in a slot.
- [x] 3.2 `Shell` in `src/ui/Shell.tsx` (header about 100-160) and `src/ui/shell.css` (`.shell > header`, `.live` about 361, `.theme-toggle` about 83, the narrow block about 251-310): regroup the header as decision 8: add `button.search-field` ("Search in <folder>/", `kbd`), wrap `.live` and `.theme-toggle` in `.header-end`, keep the narrow-layout Files/outline buttons working (`.brand + .outline-button` rules). Check: `pnpm run check`, `pnpm run build`, then `pnpm exec playwright test e2e/narrow-layout.spec.ts e2e/theme.spec.ts e2e/live-reload.spec.ts` in a slot (they read the header).

## 4. Tests on the large fixture and the browser

- [x] 4.1 Create `test/search-scale.test.ts`: 10,000-file fixture from `makeScaleFixture` (`e2e/fixture.ts` about 45), build the index, five queries (several words, some prefix), median under 300 ms; log the build time. Record the numbers in `design.md` `## Measured values`. Check: the test file in a slot.
- [x] 4.2 Create `e2e/search.spec.ts`: on a small fixture (new folder `e2e/fixtures/search/` with two or three documents that have repeated headings), Ctrl+K opens, typing, ArrowDown, Enter lands on the heading (URL fragment and heading in view); click opens; Esc restores focus to the header field; an unmatched query shows `No results for “…”`; header order (search field between brand and Live, Live directly before the toggle); narrow width; a screenshot `e2e/screenshots/search.png`. Extend the first-document check in `e2e/scale-10k.spec.ts` only if the warm timer changes its numbers (it must stay under 2 s). Check: `pnpm run build`, then `pnpm exec playwright test e2e/search.spec.ts e2e/scale-10k.spec.ts` in a slot.
