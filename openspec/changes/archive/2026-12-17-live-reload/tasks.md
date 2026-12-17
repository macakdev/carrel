# Tasks

## 1. Watcher and index

- [x] 1.1 Add `chokidar` (6.0.1, exact, passes pnpm's release-age check). Split `assembleIndex(docs, paths)` out of `buildDocIndex` in `src/core/doc-index.ts`. Check: `test/doc-index.test.ts` still green, `pnpm run check`.
- [x] 1.2 `src/server/watch/watcher.ts`: `createWatcher(root)` with ignore rules mirroring `scan`, 40 ms batching, coalescing per path, `{ subscribe, close, ready }`. Check: `test/watcher.test.ts` on a temp dir covers edit burst → one event, add, remove, rename, ignored dir, hidden folder, non-Markdown file.
- [x] 1.3 `src/server/id-index.ts`: watched mode that patches parsed docs per batch, never expires; `apply` before subscribers see the batch. Check: `test/id-index.test.ts` keeps the five-second case and adds patched index equals a fresh `buildDocIndex` after add, edit, delete.

## 2. Events route and wiring

- [x] 2.1 `src/server/routes/events.ts` (SSE, `retry`, `hello`, `change`, heartbeat), registered in `routes/index.ts`; `createApp` and `createRoutes` take the optional watcher and share one index with `doc.ts`; `run()` starts, awaits and closes the watcher. Check: `test/events-api.test.ts` covers headers, hello, one change event, foreign host 403, no stream without a watcher; `test/cli.test.ts` and `test/server.test.ts` stay green.

## 3. UI

- [x] 3.1 `src/ui/live.ts` (`EventSource`, connection state, `onChange`, reconnect refresh). Check: `pnpm run check`.
- [x] 3.2 `src/ui/Shell.tsx`, `shell.css`: refetch the tree on `tree: true` or reconnect, Live indicator, disconnected banner. Check: e2e below.
- [x] 3.3 `src/ui/Doc.tsx`, `doc.css`, new `src/ui/nearby.ts`: in-place reload keeping `scrollY`, Linked from refresh, `gone` state with nearest documents. Check: `test/nearby.test.ts` (same folder, parent fallback, cap of five, none) and the e2e below.

## 4. e2e and measurements

- [x] 4.1 `e2e/live-reload.spec.ts` on a temp copy of a fixture: edit under 1 s with scroll unchanged, added and removed file in the tree, link added in A3 shows in B, server killed then restarted (banner, reconnect, missed edit shown), deleted open file with nearest docs, restore. Screenshots `e2e/screenshots/live-reload-banner.png` and `live-reload-gone.png`. Check: `pnpm exec playwright test e2e/live-reload.spec.ts` under a slot.
- [x] 4.2 Measure watcher startup on the 10,000-file fixture and the edit-to-event latency; record under Measured values. Check: numbers in `design.md`.

## 5. Whole change

- [x] 5.1 `pnpm run ci` green; `e2e/fixtures/` untouched; update the notes this change makes stale in `product/` only through the doc-push, not here. Check: `ship-check.sh`.
