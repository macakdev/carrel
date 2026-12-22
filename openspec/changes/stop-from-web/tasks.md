# Tasks: stop-from-web

## 1. Server

- [x] 1.1 Guard and method exception: `src/server/actions.ts`, `app.ts` (check: `test/folders-api.test.ts`, "Actions only from a page of this server")
- [x] 1.2 `Roots.remove` and `POST /api/folders/<id>/remove` (check: the same file, "Remove")
- [x] 1.3 `POST /api/session/stop`, the `stopped` event and the CLI shutdown (check: `e2e/stop-from-web.spec.ts`)

## 2. Interface

- [x] 2.1 Remove control, Stop Carrel with confirmation, failure line (check: `e2e/stop-from-web.spec.ts`)
- [x] 2.2 Switching away from a removed folder, the stopped state and the start command (check: the same spec, `test/start-command.test.ts`)

## 3. Proof

- [x] 3.1 Full checks and screenshots read (check: `pnpm run ci` green)
