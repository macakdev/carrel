# Proposal

## Why

Running `carrel` again for a folder that is already open opens another browser tab and, if the default port is taken, a second server. People run `carrel` from a terminal many times a day; they want the tab they have, not a pile of tabs (R-002). The `spike-tab-reuse` result settles the mechanism: one server per folder found again by a repeat run, and an SSE `focus` event. It also says what cannot be promised: no default mechanism raises the tab in Chrome, Safari or Arc.

## What Changes

- The server writes a lock file `{ pid, port, rootHash }` for its folder into the OS state directory and removes it on a clean close (AD-05). It counts the pages connected to `/api/events` and exposes a loopback-only way to ask for that count and to send a `focus` event (AD-08).
- `carrel <folder>` first asks a live server for the same folder. With at least one connected page it sends the `focus` event, opens nothing, prints `carrel: already open at <url> (switch to the tab marked ● in your browser)` and exits 0. With no page connected it opens the existing server's URL once. A stale lock (dead pid, no answer, another folder behind the port) is ignored and replaced.
- A different folder has its own lock and its own server.
- The page reacts to the `focus` event by prefixing the document title with `● ` for a few seconds and calling `window.focus()` as a best effort.
- Out of scope: raising the tab beyond that, `window.name` and `osascript` (the spike drops one and defers the other), and a multi-folder UI.

## Capabilities

### New Capabilities
- `tab-reuse`: one server per folder, found again by a repeat run; a connected page is told "focus" instead of a new tab being opened.

### Modified Capabilities

## Impact

- New `src/server/session/` files (lock file, page counter): the only place that writes to disk, as the lint rule requires.
- `src/server/routes/events.ts` registers pages with the counter; a new `src/server/routes/session.ts`, one line in `src/server/routes/index.ts`; `src/server/app.ts` and `src/cli/main.ts` wire the session in.
- `src/ui/live.ts` handles the `focus` event.
- No new dependency (Node `http`/`fetch`, `node:crypto`, `node:os`). No network beyond 127.0.0.1.
- Product doc: AD-05 and AD-08 are cited, neither is changed.
