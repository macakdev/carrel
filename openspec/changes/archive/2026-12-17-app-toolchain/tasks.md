# Tasks

Per-task check: `pnpm run check` (ship.ci_task) plus the command named in the task. Full `pnpm run ci` once after the last task. Line ranges are hints and shift after earlier edits.

## 1. Dependencies and tooling

- [x] 1.1 In `package.json` add `hono`, `@hono/node-server`, `preact` (dependencies) and `vite`, `@biomejs/biome`, `@playwright/test` (devDependencies) with versions pinned after reading current docs via Context7; run `pnpm install`. Check: `pnpm run check` still green.
- [x] 1.2 Create `biome.json` (lint + format, ignores `dist`, `test-results`, `playwright-report`) and add scripts in `package.json`: `lint` (`biome check`), `check` = typecheck + lint + test, `build` = `tsc -p tsconfig.build.json && vite build`, `e2e` = `playwright test`, `playwright:install` = `playwright install chromium`, `ci` = check + build + e2e. Check: `pnpm run lint` exits 0.
- [x] 1.3 In `tsconfig.json` set `jsx: "react-jsx"`, `jsxImportSource: "preact"`, add `src` TSX and `e2e` to `include`; in `tsconfig.build.json` exclude `src/ui`. Create `vitest.config.ts` (`include: ["test/**/*.test.ts"]`). Check: `pnpm run typecheck`.

## 2. Server

- [x] 2.1 Create `src/server/app.ts` with `createApp({ root, uiDir })`: Host-check middleware (403 unless host is `127.0.0.1`, `localhost` or `[::1]`), `app.route("/api", routes)` from `src/server/routes/index.ts` (empty Hono, a comment marks the append point), static serving of `uiDir` with an `index.html` fallback and a path jail inside `uiDir`. Check: `test/server.test.ts` Host 403 and 200 for `/`.
- [x] 2.2 Create `src/server/listen.ts` exporting `listen(app, { port })`: bind `127.0.0.1` with `serve` from `@hono/node-server`, on `EADDRINUSE` try the next port up to 20, returning `{ port, requestedPort, close }`; one-line error when none is free. Check: `test/listen.test.ts` (busy port moves to the next, holder untouched).
- [x] 2.3 In `test/server.test.ts` add the loopback test: server address is `127.0.0.1`, and a socket to a non-loopback IPv4 address of `os.networkInterfaces()` on the server port fails with `ECONNREFUSED`/timeout. Check: `pnpm exec vitest run test/server.test.ts` under a slot.

## 3. UI

- [x] 3.1 Create `src/ui/index.html`, `src/ui/main.tsx` (renders `<App />`), `src/ui/App.tsx` (placeholder heading `carrel`, a line `Placeholder page`, a marked append point for components) and `vite.config.ts` (root `src/ui`, `base: "./"`, `outDir: "../../dist/ui"`, `emptyOutDir`, Preact JSX). Check: `pnpm exec vite build` produces `dist/ui/index.html` with no external URL (`grep -c "https\?://" dist/ui/index.html` is 0).

## 4. CLI

- [x] 4.1 Create `src/cli/opener.ts` exporting `makeOpener(env, noOpen)` (no-op, `log:<file>` append, platform command via detached `spawn`). Check: `test/cli.test.ts` cases for `--no-open` and `log:`.
- [x] 4.2 Rewrite `src/cli/main.ts`: export `run(argv, env, io)` (`parseArgs` from `node:util`: `[folder]`, `--no-open`, `--port`, `--version`, `--help`; resolve folder, one-line errors `carrel: folder not found: <path>` / `carrel: not a folder: <path>` and exit 1; start server with `uiDir` from `new URL("../ui", import.meta.url)`; print `carrel: serving <folder> at http://127.0.0.1:<port>/` and `carrel: port <n> is busy, using <m>` first when moved; call the opener; close on SIGINT/SIGTERM); the file's bottom calls `run` when executed as the entry. Check: `test/cli.test.ts` missing folder (one stderr line, exit 1), not a folder, default cwd, busy port line.

## 5. Browser test and ci

- [x] 5.1 Create `playwright.config.ts` (`testDir: "e2e"`, chromium, `outputDir: "test-results"`, reporter `list`), `e2e/fixtures/basic/README.md`, and `e2e/start.spec.ts`: spawn `node dist/cli/main.js e2e/fixtures/basic` with `CARREL_OPENER=log:<tmpfile>`, wait for the URL in the log, load it, expect the `carrel` heading, `page.screenshot` to `e2e/screenshots/start.png`, assert all requests are to `127.0.0.1`, assert the fixture hashes and mtimes are unchanged, kill the child. Run `pnpm run playwright:install` once. Check: `pnpm run build && pnpm exec playwright test` under a slot.
- [x] 5.2 Add a short `README.md` section (setup: `pnpm install`, `pnpm run playwright:install`, `pnpm run ci`). Check: full `pnpm run ci` via `ship-check.sh`.
