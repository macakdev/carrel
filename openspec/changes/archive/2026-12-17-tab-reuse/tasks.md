## 1. Session state (src/server/session)

- [x] 1.1 `lock.ts`: `stateDir`, `rootHash`, `readLock`, `writeLock`, `removeLock`; checked by `test/session.test.ts` (paths, contents, own-pid removal).
- [x] 1.2 `session.ts`: `createSession` with add/remove client, `focus()`, `count()`; checked by `test/session.test.ts`.

## 2. Server routes

- [x] 2.1 `eventsRoute` registers each stream with the session; `src/server/routes/session.ts` with `/api/session` and `/api/session/focus`, one line in `routes/index.ts`, `createApp` takes `session`; checked by `test/session.test.ts` and `test/tab-reuse.test.ts` (counts, focus event reaches an SSE reader, 403 on foreign host).

## 3. CLI

- [x] 3.1 `run()` finds a live server, reuses it (focus + "already open", or one opener call), otherwise starts, writes the lock and removes it on close; checked by `test/tab-reuse.test.ts` (both criteria, different folder, stale lock, lock removed after close) and the existing `test/cli.test.ts`.

## 4. Page

- [x] 4.1 `src/ui/live.ts` handles `focus` (title prefix for 4 s, `window.focus()`); checked by `e2e/tab-reuse.spec.ts`.

## 5. End to end and docs

- [x] 5.1 `e2e/tab-reuse.spec.ts` with the built CLI, a temp state dir and a page as the SSE client; `pnpm run ci` green; the `--help` text mentions reuse.
