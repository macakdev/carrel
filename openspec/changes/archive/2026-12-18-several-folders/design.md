# Design: several-folders

## Context

See proposal.md (Why). Board Reader.Folders (variant A, AD-36). Today one root is wired everywhere: `createRoutes({ root, watcher, session })` in `src/server/routes/index.ts` builds `createIdIndex`, `createSearchIndex` and the routes for that root; `src/cli/main.ts` creates the watcher, the session, the lock (`src/server/session/lock.ts`, keyed by `rootHash`) and `findLive` in `src/cli/reuse.ts` asks `/api/session`. The UI fetches `/api/tree`, `/api/doc`, `/api/search`, `/api/events` and routes by `location.pathname` (`src/ui/router.ts`). `renderMarkdown` (`src/core/render.ts`) writes `/<path>` links and `/api/asset?path=` image URLs. Gates: G2 no dependency (chokidar already watches; Hono, Preact stay), G3 tests use temp copies of `e2e/fixtures/`, G5 no write into a served folder and no network.

## Goals / Non-Goals

**Goals:** R-021's four criteria; `/<folder>/<path>` URLs with redirect for old URLs; per-root jail and indexes built lazily; the request-file join; the board's dropdown.
**Non-Goals:** cross-folder links or search, a saved folder list, removing a folder, adding from the browser, the changed count.

## Decisions

1. **A root registry** (`src/server/roots.ts`). `createRoots()` holds an ordered list of `Root { id, name, path, shortPath }` plus lazily built state. `add(path)` realpaths, skips a real path already registered, derives the id (name = `basename`, `root` for `/`; reserved names `api` and `assets` and a repeat name get `-2`, `-3`), and emits `folders`. `open(id)` returns `{ base, watcher, ids, search }` and builds them once: `createWatcher(path)` (awaited `ready`), then `createIdIndex(base, undefined, watcher)` and `createSearchIndex(base, watcher)` (both subscribe first), then the registry's own subscription that forwards each batch as `(id, batch)` to its listeners. Nothing is built for a root nobody opened. The CLI opens the first root before `listen` so the 2 s target is as before.
2. **Routes under the folder.** `createRoutes({ roots, session })` mounts `/folders` (`routes/folders.ts`: `{ folders: [{ id, name, path }] }`, path shortened with `~`), `/events`, `/session`, and `/:folder/doc|asset|tree|search`. A small middleware resolves `:folder` through the registry (404 when unknown), awaits `open(id)` and hands the route factories (`docRoute`, `assetRoute`, `treeRoute`, `searchRoute`) the root's `base`, `ids` and `search` as before; their code changes little because each already takes its root. `resolveInside(base, path)` is unchanged: the jail is per call to a base, so `../b/x.md` and a symlink to `b` fail on `a`'s base.
3. **`createApp` keeps a single-folder form.** `AppOptions` gets `roots?: Roots`; `root`, `watcher` and `session` still work and build a one-root registry (the watcher is attached to it), so most tests change only their URLs. The page fallback in `app.ts`: a path whose file exists in `uiDir` is served; otherwise, when the first segment is a folder id the shell `index.html` is served, else 302 to `/<firstId>` + the path (including `/`). The UI never sees a URL without a folder.
4. **Events stay one stream.** `/api/events` keeps `hello`, the heartbeat, `focus`, and `change` with `{ folder, paths, tree }`; it subscribes to the registry's forwarded batches, so roots opened later reach streams already connected. A new `folders` event (data `{}`) tells pages to refetch `/api/folders`. `src/ui/live.ts` filters `change` events by the current folder.
5. **Lock per server.** `lock.ts` stores `{ pid, port }` in `<state>/server.json`; `rootHash` stays as a helper only if still used (it is not; removed with its test). `/api/session` answers `{ pid, clients, folders: [{ id, path }] }` (real paths, so `findLive` can tell which folders are held). `findLive(dir)` reads the lock and trusts it only when the server answers with the same pid.
6. **Request file** (`src/server/session/requests.ts`). State dir `<state>/requests/` created with mode 0700. `writeRequest(dir, folder)` writes `<random>.json` `{ "path": "<real path>" }` with mode 0600 (write to a temp name, rename, so the watcher never reads half a file). `watchRequests(dir, onFolder)` uses chokidar on that directory, reads each new `*.json`, deletes it, and calls `onFolder(path)` only for an absolute path that is a readable directory; malformed content is dropped. The server adds the root, then `session.broadcast("folders")` and `session.focus()`. This module is the only place with writes; nothing in a served folder is touched and the app stays GET-only (AD-37).
7. **CLI.** `carrel a b c`: resolves and checks every folder (error names the first bad one). With a live server: each folder not in `/api/session`'s list gets a request; wait up to 3 s polling `/api/session` until all are listed (else print an error and exit 1); then with `clients > 0` send `focus` and print `carrel: added <names> to <url> (switch to the tab marked ● in your browser)`, or open the URL of the first folder given. A folder already held behaves as the repeat run does today. Without a live server: start the server with all folders, one lock, open `/<firstId>/` once. `--help` and the "only one folder" error change accordingly.
8. **Links carry the folder.** `renderMarkdown(src, docPath, { …, folder })`: `folder` (the id) prefixes internal link hrefs, ID links and the asset URL (`/api/<folder>/asset?path=`); absent keeps the old output, so `render.test.ts` stays. The doc route passes its folder id. `onArticleClick` in `Doc.tsx` already navigates by the URL the server wrote; `navigate` takes the folder-relative path and `router.ts` builds the full URL.
9. **UI routing.** `router.ts` adds `currentFolder()` (first segment), `currentPath()` (rest), `toHref(path, folder = currentFolder())` and `navigate(path, hash, folder)`. A `Folders` store (`src/ui/folders.ts`) holds the list from `/api/folders`, refetched on `folders`. Every fetch uses `/api/${folder}/…`: `Shell.tsx` (tree), `Doc.tsx` (doc, linked), `Search.tsx`. `Shell` resets tree, outline and meta when the folder changes. A folder URL with no document (`/<folder>/`) replaces itself with the first document as `/` does today.
10. **Dropdown** (`src/ui/Folders.tsx`, styles in `shell.css`). `button.folder-button` becomes enabled when two or more folders exist (`aria-haspopup="listbox"`, `aria-expanded`); the popover lists `role="option"` rows with an initials tile (up to two letters from the name, colour from a fixed palette by index), name, shortened path, a tick on the current one, and the hint line from the board. Keys: Enter/Space/ArrowDown open, arrows move, Enter chooses, Escape closes and returns focus, a click outside closes. Choosing navigates to `/<id>/`. In the narrow layout the popover is as wide as the viewport minus margins. With one folder the button stays disabled as in Reader.Main.
11. **Tests.** Vitest: `test/roots.test.ts` (ids, lazy build, dedupe), `test/jail-roots.test.ts` (doc/asset escapes into a sibling root and via symlink), `test/requests.test.ts` (mode 0600, malformed files, watch), `test/cli.test.ts` and `test/tab-reuse.test.ts` (join, lock, opener counts), per-root fixtures with the same ID and file name in `a` and `b` for `id-index`, `search` and `linked-from` API tests, and the redirect in `test/server.test.ts`. Existing API tests move to `/api/<id>/…`. Playwright: `e2e/several-folders.spec.ts` (start with two folders, dropdown, switch, a third joins through the request file with one page only, Back and reload, old URL redirect, screenshot), existing specs updated to `/<folder>/…`.

## Risks / Trade-offs

- [Every URL and API call changes] -> one router, one fetch helper (`src/ui/api.ts`), all tests updated in the same task as the code they cover.
- [A request file read half-written] -> temp name plus rename; the watcher only reacts to `*.json`.
- [A folder name equals a UI path] -> reserved names get a suffix; first-segment match decides between folder and old URL.
- [Lazy roots make the first open of a root slower] -> the CLI opens the first root before listening; `scale-10k` and `first-doc` keep their budgets, and the others build while the user reads.
- [Request file readable by other users] -> directory 0700, file 0600; only the owner's processes can write there.

## Migration Plan

Old `/<path>` URLs redirect to the first folder. An old per-root lock file in the state dir is ignored (it has a different name). Rollback is reverting the commit.

## Agent decisions

- URL name is the folder's name, with `-2`, `-3` for repeats, not a hash, because AD-36 puts the folder's name in the URL; the id is stable for the life of the server. Alternative: the root hash; rejected (unreadable URLs).
- The board's "Search all N folders" line and the ⌘1 to ⌘9 keys are left out: the first contradicts "Out of scope" (cross-folder search) and R-021 ("Search stays within the folder"); the second collides with the browser's own tab shortcuts, which a page cannot reliably override. Both are named in `report.json` notes for the integrator.
- Legacy `/api/doc` without a folder is not kept as an alias: a single scheme keeps the jail rule easy to state. Alternative: alias to the first folder; rejected.
- Main specs of `open-first-doc`, `doc-search`, `linked-from` and others still say `/api/doc` etc.; the new requirement "The API takes the folder" governs them and only `file-tree` and `tab-reuse` are modified by delta, where the text would otherwise contradict it directly. Alternative: MODIFIED deltas for every capability; rejected (large copies of unchanged text).
- The wait for the server to list an added folder is 3 s; a longer wait would hold the user's terminal.
- Vitest lock tests use `CARREL_STATE_DIR` in a temp folder (pre-answered G4).

## Measured values

- Single folder, 200 files, time to first document (`e2e/first-doc.spec.ts`, median of 5): 236 ms (budget 2000 ms).
- Single folder, 10,000 files (`e2e/scale-10k.spec.ts`, median of 5): 1597 ms and 1595 ms in two runs (budget 2000 ms).

## Evidence

- e2e/screenshots/several-folders-dropdown.png: 1280 px, dropdown open with initials tiles, names, shortened paths, a tick on the current folder and the terminal hint; matches Reader.Folders except the changed count (added by `changed-since-read`) and the left-out "Search all N folders" line and the keys.
- e2e/screenshots/several-folders-dropdown-799.png: 799 px, three folders, the popover stays inside the viewport and the folder button keeps its icon, name and caret.

## Agent decisions (apply run)

- The server opens the first root before listening and the one-folder form of `createApp` opens a handed-in watcher's root at once, so change events reach pages without waiting for a first request.
- The e2e specs that start the CLI each get their own `CARREL_STATE_DIR`, because the lock is now one file per state dir, not per folder.
- The folder dropdown keeps focus on the button (no `aria-activedescendant`, biome a11y rule); the active row is shown visually and chosen with Enter.

## Verification

Nothing the owner verifies after archive.

## For CLAUDE.md

Folders live in `src/server/roots.ts` (ids, lazy per-root watcher, `ids` and `search`); API is `/api/<folder>/doc|tree|asset|search`, pages `/<folder>/<path>`. A repeat run hands its folder over through `src/server/session/requests.ts` (request file in the state dir); the lock is `<state>/server.json`.

## Requirement mapping

| Criterion (R-021) | Requirement |
| --- | --- |
| `carrel ~/a ~/b` opens one tab with a folder switcher | One server serves several folders; Folder ids and URLs; Folder dropdown |
| `carrel ~/c` adds c, no second tab | A repeat run joins the running server; One server per machine (tab-reuse) |
| A path that leaves its root, including via another root's path, is refused | A jail per root; The API takes the folder |
| Search, Linked from and IDs stay within the current folder | Indexes stay within the folder; Links and assets keep the folder |
| Done when: reload and Back, old `/<path>` redirects | Folder ids and URLs; URL follows the open document (file-tree) |

## Cost

- forecast: L · sonnet · visible · $6.60 · 25.7M tok (priors)
- actual: $2.98 · 12.0M tok · wave · sonnet×2 · workers 2 · reviewers 2 · calls 102 · end ctx 186k
- variance: -55 % (under)
- category: estimate
- reason: The prior for a size L change was $6.60; the change needed two workers, two reviews and no gates, so the estimate was too high.
