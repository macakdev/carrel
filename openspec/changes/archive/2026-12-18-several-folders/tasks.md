# Tasks

Per-task check: `pnpm run check` (ship.ci_task) plus the command named in the task. Full `pnpm run ci` once after the last task. Line ranges are hints. The worktree may need `pnpm install --frozen-lockfile` first. Tests use temp folders copied from `e2e/fixtures/` and `CARREL_STATE_DIR` in a temp folder.

## 1. Root registry and folder API

- [x] 1.1 Create `src/server/roots.ts`: `createRoots()` with `add(path)` (realpath, dedupe, id with `-2`/`-3`, reserved `api` and `assets`), `list()`, `get(id)`, lazy `open(id)` (watcher, then `createIdIndex`, `createSearchIndex` from `src/server/id-index.ts` and `src/server/search-index.ts`, then forwards batches), `onBatch(listener)`, `onChange(listener)` for `folders`. Create `test/roots.test.ts` (ids, dedupe, a root not built until opened). Check: `pnpm run check`.
- [x] 1.2 `src/server/routes/index.ts` (`createRoutes`, about 14-29): take `{ roots, session }`, mount `/folders` (new `src/server/routes/folders.ts`: `{ folders: [{ id, name, path }] }`, home shortened to `~`) and `/:folder/doc|asset|tree|search` behind a middleware that 404s an unknown id and awaits `roots.open`. Keep the `WARM_DELAY_MS` search warm-up for opened roots. Check: `pnpm run check`.
- [x] 1.3 `src/server/app.ts` (`createApp`, `AppOptions`, the `app.get("*")` fallback about 63-77): add `roots`, keep `root`/`watcher`/`session` as a one-root form; page fallback serves `uiDir` files, serves `index.html` when the first segment is a folder id, else 302 to `/<firstId>` + path (also `/`). Check: `pnpm run check`.
- [x] 1.4 `src/server/routes/events.ts` (`eventsRoute`, about 14-45) and `src/server/session/session.ts` (`Session`): events subscribe through `roots.onBatch`, `change` data gains `folder`; add `Session.broadcast(event)` and send `folders` on `roots.onChange`. `src/server/routes/session.ts`: answer `{ pid, clients, folders: [{ id, path }] }`; drop `rootHash`. Check: `pnpm run check`.
- [x] 1.5 `src/core/render.ts` (`renderMarkdown` about 252, `doc_links` about 100-125, `idMarkup` about 137, the asset URL builder about 236-244): add `opts.folder` that prefixes internal and ID link hrefs and the asset URL; `src/server/routes/doc.ts` (`docRoute`, `linkedFrom`) passes it. Check: `pnpm run check`.
- [x] 1.6 Update the API tests to the new scheme: `test/asset-api.test.ts`, `doc-api.test.ts`, `events-api.test.ts`, `hostile.test.ts`, `linked-from-api.test.ts`, `search-api.test.ts`, `tree-api.test.ts`, `server.test.ts`, `listen.test.ts`, `render.test.ts`. Add `test/jail-roots.test.ts` (scenarios "Escape into another root", "Asset across roots", symlink into the sibling root), `test/folders-api.test.ts` ("Two folders", "Same name twice", "Unknown folder", redirect "Old URL", "GET only") and two-folder fixtures with the same ID and file name for "Same ID in two folders" and "Search within the folder". Check: `pnpm exec vitest run test/` under a slot.

## 2. Session lock and request file

- [x] 2.1 `src/server/session/lock.ts` (`Lock`, `readLock`, `writeLock`, `removeLock`, `rootHash`, about 8-57): one `server.json` with `{ pid, port }`; remove `rootHash` and its uses. Update `test/session.test.ts` and `test/tab-reuse.test.ts` ("Lock written and removed", "Stale lock"). Check: `pnpm run check`.
- [x] 2.2 Create `src/server/session/requests.ts`: `writeRequest(dir, folder)` (dir 0700, temp name then rename, mode 0600), `watchRequests(dir, onFolder)` (chokidar on `requests/`, reads, deletes, validates absolute readable directory, drops malformed). Create `test/requests.test.ts` ("Request file mode", "Bad request file"). Check: `pnpm run check` (the lint rule `lint/no-fs-write.grit` allows this folder only).

## 3. CLI

- [x] 3.1 `src/cli/reuse.ts` (`findLive`, `sendFocus`): `findLive(dir)` from `server.json`, trusted only when `/api/session` answers the same pid; return the held folders; add `waitForFolders(live, paths, ms)`. Check: `pnpm run check`.
- [x] 3.2 `src/cli/main.ts` (`run`, about 55-135, `HELP`): accept several folders, validate each, join through `writeRequest` and wait, print the "added" or "already open" line, open once when no page is connected; otherwise start one server with all folders, open the first root before `listen`, write one lock, call `watchRequests` to add roots, remove the lock on close. Update `test/cli.test.ts` ("Two folders, one tab", "Same folder twice", "Third folder, no second tab"). Check: `pnpm run check`.

## 4. UI

- [x] 4.1 `src/ui/router.ts` (`currentPath`, `toHref`, `navigate`, `replace`, about 5-45): add `currentFolder()`, folder-aware `toHref`/`navigate`; create `src/ui/api.ts` (`apiUrl(folder, route)`) and `src/ui/folders.ts` (list store from `/api/folders`, refetch on `folders`). `src/ui/live.ts` (the `EventSource`, about 43): filter `change` by folder, emit a `folders` callback. Check: `pnpm run check`.
- [x] 4.2 Use the folder in every fetch and link: `src/ui/Shell.tsx` (tree fetch about 42, reset on folder change, the `/<folder>/` replace), `src/ui/Doc.tsx` (fetches about 100 and 114, `onArticleClick` about 35-54), `src/ui/Search.tsx` (fetch about 80, hrefs about 99-201), `src/ui/Tree.tsx` (about 144), `src/ui/LinkedFrom.tsx`, `src/ui/Outline.tsx` (about 47-69). Check: `pnpm run check`.
- [x] 4.3 Create `src/ui/Folders.tsx` (dropdown, decision 10) and mount it in `Shell.tsx` where `button.folder-button` is (about 137); styles in `src/ui/shell.css` (`.folder-button` about 71-90 and 376, new `.folder-menu`). Register in `src/ui/App.tsx` only if it needs a root. Check: `pnpm run check`.

## 5. e2e and evidence

- [x] 5.1 Update the existing specs to `/<folder>/…` URLs and API paths (`grep -n "goto(\|toHaveURL\|/api/" e2e/*.ts`; `e2e/fixture.ts`, `linked-from.spec.ts`, the rest). Keep `first-doc.spec.ts` and `scale-10k.spec.ts` budgets. Check: `pnpm run e2e` under a slot, scoped via `ship-check.sh scope`.
- [x] 5.2 Create `e2e/several-folders.spec.ts` (two folders from `e2e/fixtures/`, dropdown by mouse and keyboard, switch, a third joins through a request file with one tab, reload and Back, old URL redirect, same ID in two folders) and take `e2e/screenshots/several-folders-dropdown.png` (dropdown open, 1280 px) and a 799 px one. Check: `pnpm run e2e` scoped.
- [x] 5.3 Fill `## Measured values` and `## Evidence` in `design.md`, add the `## For CLAUDE.md` text, run the full `pnpm run ci` once.
