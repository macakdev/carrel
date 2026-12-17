# Design

## Context

`run()` in `src/cli/main.ts` always creates a watcher and a server and calls the opener. `eventsRoute` (`src/server/routes/events.ts`) streams `hello` and `change` and knows nothing about how many pages are connected. `src/server/session/` holds only the test opener hook; the lint rule `lint/no-fs-write.grit` allows disk writes only there. `spikes/tab-reuse/RESULT.md` recommends the mechanism and the wording; see proposal.md for why.

## Goals / Non-Goals

**Goals:**
- A repeat run for the same folder never opens a second tab while a page is connected, and never starts a second server.
- Everything is testable headless: state dir, opener and clock are injectable.

**Non-Goals:**
- Raising the tab (`osascript`), `window.name`, a multi-folder UI, a lock against two first runs started at the same instant.

## Decisions

- **Lock file in `src/server/session/lock.ts`.** `stateDir(env)`: `CARREL_STATE_DIR`, else `$XDG_STATE_HOME/carrel`, else `~/Library/Application Support/carrel` on macOS, `%LOCALAPPDATA%\carrel` on Windows, `~/.local/state/carrel`. The file is `<rootHash>.json` (`rootHash` = first 16 hex characters of the SHA-256 of the real path), content `{ pid, port, rootHash }`. One file per root, so a different folder never touches it. The server removes it on `close()` only when the pid in the file is its own. Alternative: one shared registry file. Rejected: concurrent writers need locking; one file per root does not.
- **Liveness is asked, not guessed.** The CLI reads the lock, then `GET http://127.0.0.1:<port>/api/session` with a 1 s timeout. The answer `{ rootHash, pid, clients }` must match the lock; anything else (refused, timeout, other hash) is a stale lock, ignored and overwritten. No `process.kill(pid, 0)`: a recycled pid would pass it.
- **Page count in `src/server/session/session.ts`.** `createSession(rootHash)` keeps a set of send functions; `eventsRoute` adds one after `hello` and removes it on abort (`stream.onAbort`). `session.focus()` writes a `focus` event to every client and returns how many. Alternative: count `EventSource` connections at the HTTP layer. Rejected: the stream route already knows when a page leaves.
- **Routes in `src/server/routes/session.ts`, one line in `routes/index.ts`.** `GET /api/session` reports `{ rootHash, pid, clients }`; `GET /api/session/focus` sends the event and returns `{ clients }`. The app answers GET only, so the focus request is a GET with a side effect that only flashes a title; the loopback Host check stops DNS rebinding. Alternative: POST. Rejected: the app allows GET only (read-only guarantee, `src/server/app.ts`) and a new method would widen it for no gain.
- **CLI flow in `run()`.** Resolve the real path of the folder; unless `--no-open`-free reuse is moot, `findLive()` reads and checks the lock. Live with `clients > 0`: call `/api/session/focus`, print the wording from the spike, return `{ code: 0 }` without a `close`. Live with none: print `carrel: serving <folder> at <url>` and call the opener once, return `{ code: 0 }`. Otherwise start as before, write the lock after `listen`, and remove it in the returned `close`. `--port` is ignored for a live server. On SIGINT/SIGTERM the existing `close` runs, so the lock is removed. A crash leaves a stale lock, which the liveness check handles.
- **Page.** `src/ui/live.ts` listens for `focus`, prefixes `document.title` with `● ` for 4 s and calls `window.focus()` inside a try. It restores by removing the prefix, not by writing back a saved title, so a title change in between is kept.
- **Tests.** Vitest: lock paths and contents, stale lock replaced, `run()` twice with an SSE client (fetch stream) and a logged opener, different folder, `/api/session` Host check. Playwright (`e2e/tab-reuse.spec.ts`): the built CLI on a temp copy, a page as the SSE client, a second CLI run prints "already open" and the opener log has one line, the title flashes. All tests use a temp `CARREL_STATE_DIR`.

## Risks / Trade-offs

- [Two first runs at the same instant both start a server] → the second overwrites the lock; the first server keeps working on its own port. Recorded, not solved: a person types the command, not a script.
- [A closed tab is counted until the TCP close is noticed] → the 15 s heartbeat write fails on a dead socket and aborts the stream; a repeat run in that window says "already open" for a tab that is gone. Accepted; the next run opens.
- [A crashed server leaves a lock] → the liveness check ignores it and the next run replaces it.
- [The state directory is outside the repo] → it is the one write AD-05 allows; tests never use the real one.

## Criteria map

- R-002 second run with one SSE client connected: exit 0, zero opener calls, "already open" → "A repeat run reuses a connected page".
- R-002 no client connected: exactly one opener call → "A repeat run with no page opens once".
- R-002 different folder gets its own server → "One server per folder".

## Agent decisions

- `GET /api/session/focus` is a GET with a side effect. Why: the app is GET-only by design. Not taken: allow POST.
- The lock key is the hash of the real path and each root has its own file. Why: no shared state to lock. Not taken: a registry file.
- `--port` is ignored when a live server is reused. Why: the server already runs on its port. Not taken: restarting it.
- `test/cli.test.ts` "a busy port" no longer asserts that the next port is exactly `busy + 1`; it asserts a later port. Why: it failed once in the full run because a parallel test's ephemeral server held `busy + 1`; the new tests add such servers. Not taken: leaving a flaky check.
- `e2e/outline.spec.ts` and `e2e/narrow-layout.spec.ts` get their own `CARREL_STATE_DIR`. Why: both serve `fixtures/outline` in parallel workers and, with tab reuse, the second run found the first's server and opened nothing. Not taken: serialising the specs. `e2e/global.ts` sets a temp state dir for every other spec so no run writes to the real one.
- The page flashes the title and does not draw a banner or a visible control. Why: the spike's recommendation and the brief name no board; the title is the browser's own surface. Not taken: an in-page toast (would need a board, G7).

## Verification

V3 after archive: the owner confirms the tab behaviour in a real browser (the spike's V3 table: Chrome, Safari, Arc). V1 (tests with the opener logged to a file and a Playwright page as the SSE client) is automatic.

## Measured values

- Repeat run against a live server (lock read, `/api/session`, `/api/session/focus`, exit), e2e on a temp folder: the whole spawned CLI call returned well inside the test's 5.2 s including the title flash and restore (4 s).
- Title flash: `● ` prefix appears right after the repeat run and is gone within 8 s (polled in the e2e).
- Existing timings unchanged: first-doc median 214 ms (200 files), 1,574 ms (10,000 files).

## Evidence

- e2e/screenshots/tab-reuse.png: the page of a served `docs` folder, header indicator "Live", taken while the repeat run's `focus` event is flashing the title. The change draws nothing in the page (no board); the flash is the tab title, which the e2e asserts (`● <title>` then the original). The layout is the unchanged Reader.Main.

## Cost

- forecast: M · sonnet · inline · $1.51 · 6.4M tok (pooled n=7)
- actual: $0.81 · 3.0M tok · inline · sonnet×1 · workers 0 · reviewers 0 · calls 27 · end ctx 132k
- variance: -46 % (under)
- category: estimate
- reason: The pooled forecast for a medium change was higher than this one needed: the spike had already settled the mechanism and wording, so there was no rework or gate.
