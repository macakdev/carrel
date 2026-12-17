# Proposal

## Why

Agents edit the docs while the owner reads them. Today the page shows what the folder held when it was opened, so the reader reloads by hand and loses their place (R-008). The link list (R-007) is stale for up to five seconds and does not follow an added link.

## What Changes

- The server watches the served folder (chokidar), updates the in-memory link index incrementally for the files that changed, and streams the changes to open pages over `GET /api/events` (SSE).
- The open page re-renders in place when its file changes, in under a second, with the scroll position unchanged and no loading state in between.
- Files added, removed or renamed update the tree without a reload.
- Linked from refreshes after every change, so a link added in A3 shows up in B.
- When the server stops, the page shows a "disconnected" banner and the header "Live" indicator goes quiet; when the server is back the page reconnects and refreshes itself.
- When the open file is deleted the page says it no longer exists and lists the nearest documents.

Out of scope: tab reuse and focus events (`tab-reuse`), search. The watcher never writes into the served folder.

## Capabilities

### New Capabilities
- `live-reload`: file changes in the served folder reach the open page: incremental index update, an SSE change stream, in-place re-render that keeps scroll, tree and Linked-from refresh, disconnected banner with reconnect, and a deleted-document state.

### Modified Capabilities

## Impact

- Code: new `src/server/watch/` (watcher, change hub), `src/server/routes/events.ts`, `src/server/id-index.ts` (patchable), `src/core/doc-index.ts` (assemble step split out), `src/cli/main.ts` (starts and stops the watcher), `src/ui/live.ts`, `src/ui/Doc.tsx`, `src/ui/Shell.tsx`, `src/ui/doc.css`, `src/ui/shell.css`.
- Requirements: R-008 (all four criteria) and the live-update criterion of R-007. Decisions: AD-05, AD-21 (the five-second cache stays for a server without a watcher). Board: Reader.Main.
- New dependency: `chokidar` (named in Protocol G2 and Architecture). No network call, no telemetry, no write into the served folder.
- Tests: `test/`, `e2e/live-reload.spec.ts` on a temp copy of a fixture.
