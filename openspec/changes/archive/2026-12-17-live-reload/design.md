# Design

## Context

The server holds no state except `createIdIndex` (`src/server/id-index.ts`): a lazy `DocIndex` rebuilt from the whole folder when it is older than five seconds (AD-21). `buildDocIndex` (`src/core/doc-index.ts`) reads every document and assembles the link maps in one function. `/api/tree` and `/api/doc` scan or read on every request. The UI (`Shell.tsx`, `Doc.tsx`) fetches once per path and the window itself scrolls. Board Reader.Main draws a green "Live" dot in the header; a banner and a deleted-document state are not drawn. See proposal.md for why.

## Goals / Non-Goals

**Goals:**
- A change reaches the open page in well under one second and nothing the reader sees jumps.
- The index is patched for the changed files only (10,000-file folders, AD-17).
- A missed change is never silent: after a reconnect everything on screen is refetched.

**Non-Goals:**
- Tab reuse and focus events (`tab-reuse` adds its own event type to the same stream later), search, any write to the folder.

## Decisions

- **chokidar 6.0.1, one watcher per server, in `src/server/watch/watcher.ts`.** `createWatcher(root)` watches the root with `ignoreInitial`, `followSymlinks: false`, and an `ignored` function that mirrors `scan` (hidden folders, `node_modules`, non-Markdown files; folders are never ignored by extension). It returns `{ subscribe, close, ready }`. chokidar is the named dependency of G2 and Architecture. Alternative: `fs.watch({ recursive })`. Rejected: event shapes differ by platform and the architecture names chokidar.
- **Events are batched for 40 ms and coalesced per path.** Raw chokidar events (`add`, `change`, `unlink`, `addDir`, `unlinkDir`) collect into `{ changed, added, removed, tree }`; `tree` is true for any add, unlink, addDir or unlinkDir. The batch is passed to subscribers once. Alternative: `awaitWriteFinish`. Rejected: its stability threshold costs a polling delay against the 1 s target; a torn read shows up as a second event a few ms later.
- **The server applies a batch to the index first, then tells the pages.** `createIdIndex(base, { watcher })` keeps the `docs` map across batches: for each changed or added path it re-reads and `parseDoc`s that one file, for each removed path it deletes the entry, then `assembleIndex(docs, paths)` rebuilds the link maps from the parsed docs in memory (no file reads). `buildDocIndex` is split into the read phase and the exported `assembleIndex`; its result is unchanged. The `paths` for tree order come from the sorted set kept next to `docs`. A watched index never expires; an index without a watcher keeps the five-second rule and its test. Alternative: patch the maps edge by edge. Rejected: the assemble step is a few milliseconds for 10,000 parsed docs and one code path cannot drift from `buildDocIndex`.
- **`GET /api/events` is an SSE stream built with `hono/streaming`.** It sends `retry: 1000`, a `hello` event on connect, `change` events as `{"paths":[...],"tree":true|false}` (`paths` are the added, changed and removed Markdown files), and a comment heartbeat every 15 s so idle proxies and `closeAllConnections` behave. The route lives in `src/server/routes/events.ts` and is registered with one line in `routes/index.ts` only when the app has a watcher. Alternative: WebSocket. Rejected: SSE is what AD-08 and the architecture use and the browser reconnects by itself.
- **Wiring.** `createApp({ root, uiDir, watcher? })` passes the watcher and one shared index to `createRoutes`; `doc.ts` takes the index from there instead of creating its own. `run()` in `src/cli/main.ts` creates the watcher before listening, waits for `ready`, and closes it in the `close` it returns. Tests that call `createApp` without a watcher get no `/api/events` and the old cache.
- **UI: one `EventSource` in `src/ui/live.ts`.** It exposes `useLive()` (connection state) and `onChange(fn)`. `open` after an `error` counts as a reconnect and fires a synthetic "everything changed" notification. `Shell` refetches `/api/tree` on `tree: true` or reconnect and shows the banner (`role="status"`, text "Disconnected from the Carrel server. Reconnecting…") plus the header Live indicator (dot and "Live", muted dot and "Offline" when down). Alternative: poll. Rejected: the stream is the point of the change.
- **UI: reload without a flash.** `Doc` refetches the open path when a change names it (or after a reconnect, or when it shows the deleted state), keeping `state.kind === "doc"` while the request runs, and only swaps `html` if the text differs. After the swap it restores `window.scrollY` in a layout effect and again after `enhance` finishes (Shiki and Mermaid change heights); a reload with a hash does not scroll to the heading. Linked from refetches on every change event.
- **UI: deleted document.** A reload that answers 404 while a document was showing becomes `{ kind: "gone", path }`: "<path> no longer exists." and a list of the nearest documents computed from the tree paths already in `Shell`: same folder, else the closest parent folder with any Markdown file, at most five, in tree order. A later change naming the path refetches, so a restored file reappears. The existing `missing` state (never existed) keeps its text.
- **Tests.** Vitest: watcher batching and ignore rules on a temp dir, index patching against a fresh `buildDocIndex` (equal maps), the events route headers and first events, nearest-document helper. Playwright (`e2e/live-reload.spec.ts`): the test copies a fixture to a temp folder, starts `dist/cli/main.js` on it, and writes only there; `e2e/global.ts` still guards `e2e/fixtures/`.

## Risks / Trade-offs

- [A write seen mid-way gives a half-written document] → the next event arrives a few ms later and re-renders; a file that cannot be read drops out of the index and the stream goes on.
- [chokidar's initial walk of 10,000 files delays startup] → the server starts after `ready`; the measured start cost goes under Measured values and the opener still opens after the listen line. If it exceeds the 2 s first-doc target the walk moves behind the listen (a decision, not a gate).
- [Editors that save by rename produce unlink + add] → the batch coalesces by path; a path both removed and added in one batch counts as changed.
- [`EventSource` limit of six connections per host with several tabs open] → the future tab-reuse design keeps one page per root; recorded, not solved here.

## Criteria map

- R-008 open file changed, page updates < 1 s, scroll unchanged → requirements "Change stream", "Change events are quiet and ordered", "Open document updates in place".
- R-008 files added or removed, tree updates without reload → "Tree follows the folder".
- R-008 server stopped, "disconnected" banner, reconnects → "Disconnected banner and reconnect".
- R-008 deleted open file, "no longer exists" with nearest docs → "Deleted open document".
- R-007 adding a link in A3 updates B without restart → "Link index follows the folder", "Open document updates in place".

## Agent decisions

- Banner text and the header Live indicator are not on the board (it draws "Live" only). Why: the brief asks for the banner and the board gives the indicator's look. Not taken: a gate; a banner in the theme's existing tokens is not a platform convention being replaced.
- Reload swaps the HTML only when it changed. Why: no needless Shiki and Mermaid redraw, no flash. Not taken: always swap.
- Nearest documents are computed in the browser from the tree paths. Why: the tree is already there and stays current through the same stream. Not taken: a `/api/nearby` route.
- Event payload carries paths, not content. Why: the page refetches through the path jail and sanitizer, so nothing new reaches the browser unsanitized. Not taken: pushing rendered HTML.

## Verification

Not needed. The automatic checks and the screenshots (V1, V2) cover the brief; nothing here needs the owner's device.

## Measured values

Seeded 10,000-file fixture (`scripts/gen-fixture.mjs`), copied to a temp folder, macOS, median of 5 where a median is named:

- Watcher startup (`createWatcher` until `ready`): 123 ms.
- First index build (once, lazily, unchanged from before): 1,217 ms.
- Write to batch delivered to subscribers, index already patched: median 256 ms (244, 246, 256, 259, 274 ms; chokidar's atomic-write window is part of it).
- `get()` of the patched index right after a batch: 0 ms (the maps were rebuilt inside the batch).
- Edit to updated page, e2e on a small temp copy (`e2e/live-reload.spec.ts`): under 1,000 ms, asserted in the test.

## Evidence

- e2e/screenshots/live-reload-banner.png: server stopped, last document kept on screen, header indicator "Offline", banner "Disconnected from the Carrel server. Reconnecting…" as a strip at the bottom that covers neither tree nor document. The board draws only the green "Live" indicator, so the banner is a deviation the owner sees in the report (not drawn on Reader.Main).
- e2e/screenshots/live-reload-gone.png: deleted open file, "notes/one.md no longer exists." with "Nearby documents" listing notes/two.md, header indicator "Live", tree already without one.md. Not drawn on Reader.Main either; follows the board's tokens and measure.
- The header "Live" indicator (dot and label, right side) matches Reader.Main.

## Cost

- forecast: M · sonnet · inline · visible · $1.75 · 7.2M tok (pooled n=6)
- actual: $2.36 · 10.2M tok · inline · sonnet×1 · workers 0 · reviewers 1 · calls 74 · end ctx 188k
- variance: +35 % (over)
- category: scope
- reason: The change grew a bottom-strip banner, a Live indicator and a deleted-document state that the board does not draw, plus a patched index, so it cost more than a plain M.
