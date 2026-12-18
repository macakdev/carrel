## Why

`carrel a b` has to serve several folders from one server and one tab, because "one carrel per folder" is the owner's pain (R-021, BA-06, IN-049): every project gets its own port and its own tab. A repeat `carrel c` must join the running server instead of starting another one. Each folder keeps its own path jail (AD-03), and the server stays GET-only: the later run hands its folder over through a file in carrel's state dir, not through a route (AD-37). The URL begins with the folder's name so links, reload and Back keep working (AD-36).

## What Changes

- **One server, many roots (AD-30).** `carrel a b` registers both folders; each root has a stable id (its URL name: the folder's name, `-2`, `-3` for a repeat name). The lock is keyed per server, not per root hash.
- **Join through a request file (AD-37).** A later `carrel c` finds the running server through the session lock, writes a request file (mode 0600) into carrel's state dir (`src/server/session/` only) and waits until the server lists the folder. The running server watches that directory, adds the root and sends the open tab a `focus` event and a `folders` event. No new HTTP route: the app stays GET-only.
- **Per-root state.** `resolveInside` jails per root; scan, watcher, link and ID index and search index belong to one root and are built when that root is first opened.
- **URL scheme.** Pages are `/<folder>/<path>`; the API takes the root: `/api/<folder>/doc|tree|asset|search`; `/api/folders` lists the folders; `/api/events` stays one stream whose `change` events name the folder. A phase-1 URL `/<path>` and `/` redirect to the first folder. Doc links, assets, search results, Linked from, outline anchors and the session focus keep working.
- **Folder dropdown (AD-36).** The header's folder button opens the dropdown of board Reader.Folders (initials, name, path), with a hint on how to add a folder. With one folder the screen stays Reader.Main (no dropdown). The changed count is added later by `changed-since-read`.

## Out of scope

- Cross-folder links and search, a saved list of folders, removing a folder from a running server (restart instead), adding a folder from the browser.
- The changed count in the dropdown (`changed-since-read`), the board's "Search all N folders" line and the ⌘1 to ⌘9 keys (see design, Agent decisions).

## Capabilities

### New Capabilities

- `several-folders`: roots, folder ids and URLs, per-root jail and indexes, folder API, request-file handoff, the dropdown.

### Modified Capabilities

- `tab-reuse`: one server for all folders, a lock per server; a repeat run for a folder the server already holds keeps its behaviour.
- `file-tree`: tree API and document URLs carry the folder.

## Impact

- Requirement R-021; decisions AD-30, AD-36, AD-37 (and AD-03, AD-05 kept); board Reader.Folders.
- Code: `src/server/` (new `roots.ts`, `routes/index.ts`, `routes/folders.ts`, `app.ts`, `routes/events.ts`, `session/lock.ts`, new `session/requests.ts`), `src/cli/` (`main.ts`, `reuse.ts`), `src/core/render.ts` (link URLs take a folder prefix), `src/ui/` (router, Shell, Doc, Search, Tree, LinkedFrom, Outline, new `Folders.tsx`, `shell.css`).
- Existing tests and e2e that call `/api/...` or `/<path>` are updated to the new scheme in the same task; `e2e/first-doc.spec.ts` and `e2e/scale-10k.spec.ts` keep their time targets.
