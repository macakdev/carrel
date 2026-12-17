# Tasks

Per-task check: `pnpm run check` (ship.ci_task) plus the command named in the task. Full `pnpm run ci` once after the last task. Line ranges are hints and shift after earlier edits.

## 1. Core: scan, first doc, render

- [x] 1.1 Add `markdown-it` (dependencies) and `@types/markdown-it` (devDependencies) in `package.json`, versions pinned after reading current docs via Context7; run `pnpm install`. Check: `pnpm run typecheck`.
- [x] 1.2 Create `src/core/scan.ts` exporting `scan(root)`: recursive `readdir` (`withFileTypes`), skip dot directories and `node_modules`, skip symlinks, keep `.md`/`.markdown`, subfolders first then files by code-unit order, root-relative `/` paths. Check: `test/scan.test.ts` (ignored directories, tree order, extensions, symlink skipped).
- [x] 1.3 Create `src/core/first-doc.ts` exporting `firstDoc(paths)`: root-level `readme.md` then `index.md` case-insensitively, else `paths[0]`, else `undefined`. Check: `test/first-doc.test.ts` (README over index.md, index.md over others, case, nested README not special, empty).
- [x] 1.4 Create `src/core/render.ts` exporting `renderMarkdown(src)` with a module-level `markdown-it` instance (`html: false`, `linkify: false`). Check: `test/render.test.ts` (heading, escaped `<script>`).

## 2. Server

- [x] 2.1 Create `src/server/routes/doc.ts` exporting `docRoute(root)`: `GET /` with optional `path` as in design decision 4 (400 for NUL, absolute, outside root, non-Markdown, ignored directory segment; `realpath` recheck; 404 for missing or no Markdown), JSON `{ path, html }`. Check: `test/doc-api.test.ts` against `createApp` (first doc without path, explicit path, `../x.md`, absolute, `data.json`, `.hidden/a.md`, missing, empty folder).
- [x] 2.2 In `src/server/routes/index.ts` replace the static `routes` by `createRoutes({ root })` registering `routes.route("/doc", docRoute(root))`, and in `src/server/app.ts` (`createApp`, about line 33 where `app.route("/api", routes)`) call it with `opts.root`. Check: `pnpm run check` including the existing `test/server.test.ts`.

## 3. UI

- [x] 3.1 Create `src/ui/Doc.tsx` (fetch `/api/doc`, render `html` in `<article data-testid="doc">`, on 404 the paragraph "No Markdown files found in this folder.") and use it in `src/ui/App.tsx` in place of the placeholder heading. Check: `pnpm exec vite build` and `grep -c "https\?://" dist/ui/index.html` is 0.

## 4. Browser tests

- [x] 4.1 Create `e2e/fixture.ts` (`makeFixture(dir)` with 200 files and the marker line in `README.md`; recursive `snapshot(dir)`) and update `e2e/start.spec.ts` to expect the text of `e2e/fixtures/basic/README.md` and to use the shared `snapshot`. Check: `pnpm run build && pnpm exec playwright test e2e/start.spec.ts` under a slot.
- [x] 4.2 Create `e2e/first-doc.spec.ts` as in design decision 7 (five runs, median < 2000 ms, timings printed, fixture unchanged). Check: `pnpm run build && pnpm exec playwright test e2e/first-doc.spec.ts` under a slot; write the timings under Measured values.
- [x] 4.3 Add a short `README.md` note that `carrel [folder]` opens README.md or index.md first. Check: full `pnpm run ci` via `ship-check.sh`.
