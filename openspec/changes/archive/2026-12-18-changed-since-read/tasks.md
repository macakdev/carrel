# Tasks

Per-task check: `pnpm run check` (ship.ci_task) plus the command named in the task. Full `pnpm run ci` once after the last task. Line ranges are hints. The worktree may need `pnpm install --frozen-lockfile` first. Tests use temp folders copied from `e2e/fixtures/`.

## 1. Server fields

- [x] 1.1 `src/server/roots.ts`: add and export `rootIdOf(realPath)` (SHA-256, first 16 hex). `treeRoute` in `src/server/routes/tree.ts` (about 6-16): return `rootId` and `mtimes` (`stat().mtimeMs`, 64 at a time, 0 on failure) parallel to `paths`. Extend `test/tree-api.test.ts` ("Root id and times", "Two folders, two root ids"). Check: `pnpm run check`.

## 2. Diff and store

- [x] 2.1 Create `src/ui/block-diff.ts`: `blocksOf(html)` (DOMParser, top-level children, collapsed `textContent`, empty ones left out) and the pure `diffBlocks(before, after)` with prefix/suffix trim, LCS, gap pairing and the 4,000 by 4,000 fallback. Create `test/block-diff.test.ts` ("Block diff", added, removed, changed, unchanged, empty before). `blocksOf` uses the DOM; the diff takes string arrays so Vitest runs it with none. Check: `pnpm run check`.
- [x] 2.2 Create `src/ui/changed-store.ts`: `Backend`, `createChangedStore(backend)`, `idbBackend()` (database `carrel-changed`, stores `meta` and `text`, key `[rootId, path]`, prefix read by key range), and `src/ui/changed.ts` `changedPaths(paths, mtimes, seen)`. Create `test/changed-store.test.ts` ("Two roots, separate histories", "Stored on open", marking rule: never opened, empty store, older and equal times). Check: `pnpm run check`.

## 3. UI

- [x] 3.1 `src/ui/Shell.tsx` (`TreeData` about 15-18, tree effect about 42-60): keep `rootId` and `mtimes`, load `seen` for the folder, recompute `changed` on a tree refetch and on a store change; pass `changed` to `Tree`. `src/ui/Tree.tsx` (file row about 160-170, `.changed-slot`): render the dot with `aria-label="changed since you last read it"` for paths in `changed`. Styles in `src/ui/shell.css` (`.changed-slot` about 456). Check: `pnpm run check`.
- [x] 3.2 `src/ui/Doc.tsx` (`load` about 108-160, the `html` effects about 215-235): baseline logic, `diffBlocks`, store write, tints applied to `article.children` before `enhance`, removed and Before nodes built with `textContent`, state for the bar. Create `src/ui/ChangedBar.tsx` (counts, age, Next change, Mark as read) and the tint and bar styles in `src/ui/doc.css` with dark values. Check: `pnpm run check`.
- [x] 3.3 `src/ui/folder-list.ts` (`useFolders`): add `useChangedCounts(folders)`; `src/ui/Folders.tsx` (option row about 120-140): a count pill beside each folder with a count above 0; styles in `shell.css`. Check: `pnpm run check`.

## 4. e2e and evidence

- [x] 4.1 Create `e2e/changed-since-read.spec.ts` (see design, Tests): temp fixture copy, edits during the run, no reload, summary bar and tints, Mark as read, never-opened not marked, server restart on the same port with a second temp folder (separate histories), dropdown count; screenshots in `e2e/screenshots/` (`changed-since-read-doc.png`, `changed-since-read-tree.png`). Check: `pnpm exec playwright test e2e/changed-since-read.spec.ts` under a slot.
- [x] 4.2 Full checks (`pnpm run ci` through `ship-check.sh`), compare the screenshots with the board, write `## Measured values` (tree answer time at 10,000 files with the mtimes) and `## Evidence` in `design.md`.
