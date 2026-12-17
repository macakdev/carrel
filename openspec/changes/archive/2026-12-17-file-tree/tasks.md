# Tasks

Per-task check: `pnpm run check` (ship.ci_task) plus the command named in the task. Full `pnpm run ci` once after the last task. Line ranges are hints and shift after earlier edits.

## 1. Core and API

- [x] 1.1 In `test/scan.test.ts` add cases for `.git/a.md`, a `.markdown` file, and tree order across two levels (`a/x/1.md`, `a/2.md`, `b.md`); `scan` in `src/core/scan.ts` (about 17-37) is not changed unless a case fails. Check: `pnpm exec vitest run test/scan.test.ts` in a slot.
- [x] 1.2 Create `src/core/doc-index.ts`: `buildDocIndex(root, paths, opts)` as design decision 8 (`parseDoc`, `resolveHref`, link maps from `spikes/scale-10k/pipeline.mjs` about 44-160, in TypeScript; own markdown-it instance; read concurrency 64; no text kept). Create `test/doc-index.test.ts`: title, headings, internal link with anchor, link leaving the root ignored, broken link counted, ID mention. Check: `pnpm run check`.
- [x] 1.3 Create `src/server/routes/tree.ts` exporting `treeRoute(root)` (`GET /` returning `{ name, paths }`), register it in `createRoutes` in `src/server/routes/index.ts` (about 5-10). Create `test/tree-api.test.ts` against `createApp`: order with folders first, ignored folders, `.markdown`, empty folder `paths: []`, folder unchanged. Check: `pnpm run check`.

## 2. UI

- [x] 2.1 Create `src/ui/tree-model.ts` (`buildTree`, `visibleItems`, `ancestors`) and `test/tree-model.test.ts` (nesting in list order, visible items with a collapsed folder, ancestors of a nested path). Check: `pnpm run check`.
- [x] 2.2 Create `src/ui/router.ts` (`currentPath`, `navigate`, `replace`, a subscription for `popstate`), and change `Doc` in `src/ui/Doc.tsx` to take a `path` prop, fetch `/api/doc?path=`, ignore superseded responses, report the resolved path of the first document through an `onResolved` prop, and show the not-found sentence for 404 with a path. Check: `pnpm run check`.
- [x] 2.3 Create `src/ui/Tree.tsx` (ARIA tree, roving tabindex, keyboard as in the spec, lazy children, links with click handler) and `src/ui/Shell.tsx` (header, `nav`, `main` with `Doc`, empty `aside` "On this page"; holds the path and the tree state; `replace` the root URL once the first document is known), use `Shell` in `src/ui/App.tsx` (about 3-9), add `src/ui/shell.css` with the board's tokens and a dark palette, import it in `src/ui/main.tsx`. Check: `pnpm run check`, then `pnpm exec vite build` in a slot and `grep -c "https\?://" dist/ui/index.html` is 0.

## 3. Tests of the whole

- [x] 3.1 Extend `e2e/fixture.ts` with `makeScaleFixture(dir)` (runs `scripts/gen-fixture.mjs --out <dir> --files 10000`), create `test/doc-index-scale.test.ts` (median of 5 `scan` + `buildDocIndex` on it, under 2000 ms, 10,000 docs, timeout 60 s). Check: `pnpm exec vitest run test/doc-index-scale.test.ts` in a slot.
- [x] 3.2 Create `e2e/file-tree.spec.ts` as design decision 10 (including the screenshot `reader-main.png`) and `e2e/scale-10k.spec.ts` as decision 9; update `e2e/first-doc.spec.ts`, `e2e/start.spec.ts`, `e2e/render.spec.ts` only where the shell changes what they see. Check: `pnpm run build` then `pnpm exec playwright test e2e/file-tree.spec.ts e2e/scale-10k.spec.ts` in a slot.

## 4. Closing

- [x] 4.1 Run the full `pnpm run ci` through `ship-check.sh`; write Measured values and Evidence in `design.md`; verify every requirement of `specs/file-tree/spec.md` has a test.
