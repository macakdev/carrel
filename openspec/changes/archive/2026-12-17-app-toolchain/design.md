# Design: app-toolchain

## Context

See proposal.md (Why). Today `src/` holds `cli/main.ts` (prints a stub) and `core/version.ts`; `package.json` has TypeScript, Vitest and `@types/node`; `ci` is `check` + `build` (`tsc -p tsconfig.build.json`, which emits `dist/`). The folder layout is fixed by architecture.md: `cli/`, `core/`, `server/`, `ui/`, `test/`, `e2e/`.

Gates: G2 pre-answered (Hono, Vite, Preact, Playwright and their dev tools; keep the list short, prefer Node built-ins); G4 pre-answered (`pnpm exec playwright install chromium` once); G5 (no outbound network at runtime, no CDN asset, no write into the served folder).

## Goals / Non-Goals

**Goals:** a server, a UI, a CLI and a browser test that prove R-001's start-up criteria; seams that later changes append to in one line.

**Non-Goals:** scanning, rendering, tree, tab reuse, packaging, real content.

## Decisions

1. **Dependencies.** Runtime: `hono`, `@hono/node-server`, `preact`. Dev: `vite`, `@biomejs/biome`, `@playwright/test`. Versions are pinned at apply time after reading each package's current docs with Context7 and confirming `pnpm run ci` is green (candidates seen on the registry: hono 5.0.3, @hono/node-server 2.1.13, preact 11.3.0, vite 8.4.4, @biomejs/biome 2.6.11, @playwright/test 1.66.0). No `@preact/preset-vite`: JSX is configured in `vite.config.ts` and `tsconfig.json` (`jsxImportSource: "preact"`), which saves a dependency. If Vite cannot compile Preact JSX without the preset, adding it is covered by the G2 pre-answer ("their dev tools"). No `tsx`/`ts-node`: the CLI is run from `dist/`. Argument parsing uses `node:util` `parseArgs`; the server port probe uses `node:net`.
2. **Lint: Biome**, one dev dependency covering lint and format check, `pnpm run lint` (`biome check`), part of `check`. Alternative: ESLint; rejected because it needs several plugins for TypeScript.
3. **Build.** `pnpm run build` = `tsc -p tsconfig.build.json` (server and CLI to `dist/`) then `vite build` (UI to `dist/ui`). `tsconfig.build.json` excludes `src/ui` (the UI is bundled by Vite, typechecked by `tsc --noEmit`). The CLI finds the UI at `new URL("../ui", import.meta.url)` (from `dist/cli/main.js` this is `dist/ui`).
4. **Server.** `src/server/app.ts` exports `createApp(opts: { root: string, uiDir: string })` returning a Hono app: a Host-check middleware (only `127.0.0.1:<port>`, `localhost:<port>`, `[::1]:<port>`, else 403), `app.route("/api", routes)` where `src/server/routes/index.ts` is the one-line registry (empty now, later changes append), and static serving of `uiDir` with `index.html` fallback, implemented with `node:fs` (no `serveStatic` import path pitfalls and a path jail inside `uiDir`). `src/server/listen.ts` exports `listen(app, {port, host: "127.0.0.1"})`: tries the preferred port (default 4747), on `EADDRINUSE` tries the next, up to 20 ports, then fails with one line; returns `{port, requestedPort, close}`. Errors are one-line `Error` messages the CLI prints without a stack.
5. **CLI.** `src/cli/main.ts` parses args (`[folder]`, `--no-open`, `--port <n>`, `--version`, `--help`), resolves and `stat`s the folder (`carrel: folder not found: <path>` or `carrel: not a folder: <path>` on stderr, exit 1), starts the server, prints `carrel: serving <folder> at http://127.0.0.1:<port>/` (and `carrel: port <n> is busy, using <m>` first when it moved), then calls the opener. `src/cli/opener.ts` exports `makeOpener(env, noOpen)`: `--no-open` gives a no-op; `CARREL_OPENER=log:<file>` appends the URL and a newline; otherwise the platform command (`open` on macOS, `xdg-open` on Linux, `cmd /c start` on Windows) via `child_process.spawn` detached. The process stays alive until SIGINT/SIGTERM, then closes the server. The cli logic is exported as `run(argv, env, io)` so Vitest can test it without spawning.
6. **UI.** `src/ui/index.html`, `src/ui/main.tsx` renders `<App />`; `src/ui/App.tsx` renders a placeholder heading ("carrel") and a line "Placeholder page" plus a registry list of components (one-line appends). Vite root is `src/ui`, output `dist/ui`, `base: "./"`, no external asset.
7. **Tests.** Vitest (`vitest.config.ts`, `include: test/**/*.test.ts`, so `e2e/` is excluded): `test/cli.test.ts` (missing folder message and exit code, not-a-folder, default cwd, `--no-open`, `CARREL_OPENER=log:`), `test/listen.test.ts` (busy port moves to the next and says so in one line, foreign holder untouched), `test/server.test.ts` (Host check 403, bound to 127.0.0.1, and a non-loopback socket fails: connect to the machine's first non-internal IPv4 address from `os.networkInterfaces()`; with none, the test asserts `server.address()` is `127.0.0.1` and records that the socket check had no interface). Playwright: `playwright.config.ts` (`testDir: e2e`, chromium only, `outputDir: test-results`, `webServer` none), `e2e/start.spec.ts` spawns `node dist/cli/main.js e2e/fixtures/basic` with `CARREL_OPENER=log:<tmp>`, reads the URL from the log, opens it, expects the heading, saves `e2e/screenshots/start.png`, and asserts every request (`page.on("request")`) is to 127.0.0.1; the fixture folder hash and mtimes are compared before and after (Checks section of the brief). `e2e/fixtures/basic/` holds one `README.md`.
8. **Scripts.** `check` = typecheck + lint + test; `build` as above; `e2e` = `playwright test`; `ci` = `pnpm run check && pnpm run build && pnpm run e2e`; `playwright:install` = `playwright install chromium` (documented in README, run once).
9. **Contention points.** `server/routes/index.ts` and `ui/App.tsx` are written so a later change adds one import line and one registration line; architecture.md's folder layout is unchanged.

## Risks / Trade-offs

- [Vite or Preact major versions may need JSX settings that differ from older docs] -> read current docs, pin what passes `pnpm run ci`; the preset is the documented fallback.
- [`playwright install chromium` downloads a browser (G4)] -> allowed once, never in `ci`; a missing browser fails with Playwright's own message, recorded in `notes` as `env`.
- [A fixed default port 4747 can collide with another worker's server] -> the busy-port fallback is the feature; tests use port 0 or `--port`.
- [No non-loopback interface in a sandbox] -> the socket test degrades to the address assertion.

## Migration Plan

None. Rollback is reverting the commit; `product/` is untouched.

## Agent decisions

- Capability named `app-toolchain` (Tracker). Alternative: `start-server`; rejected, the Tracker names it.
- No `@preact/preset-vite` (fewer dependencies, G2). Alternative: use the preset; kept as a fallback.
- Biome over ESLint (one dependency). Alternative: ESLint; rejected.
- Default port 4747 with fallback of up to 20 ports. Alternative: always port 0; rejected because R-001 asks for "a busy port moves to the next free port".
- Host check is included here though only loopback binding is in the brief, because AD-03 lists it and it is a few lines. Alternative: leave to `read-only-security`; rejected, that change would otherwise have to rework the app factory.
- Vite 8 compiles Preact JSX through `oxc.jsx` (`runtime: automatic`, `importSource: preact`) with no preset, as planned. `--port 0` (tests) does not print the "busy" line. Alternative: print it whenever ports differ; rejected, 0 means any port. The "Host" test uses `node:http` because `fetch` forbids overriding Host.
- The two R-001 criteria owned by `open-first-doc` (2 s timing, first doc choice) are not built here.

## Measured values

Pinned: hono ^5.0.3, @hono/node-server ^2.1.13, preact ^11.3.0, vite ^8.4.4, @biomejs/biome ^2.6.11, @playwright/test ^1.66.0. `pnpm run ci` (check + build + e2e) passes in about 5 s with Chromium installed. UI bundle: 11.67 kB JS, 0 external URLs in `dist/ui/index.html`.

## Evidence

- e2e/screenshots/start.png: placeholder page served by the built CLI, heading `carrel` and line `Placeholder page` (no board for this change; gitignored, regenerated by `pnpm run e2e`).

## Verification

## For CLAUDE.md

`pnpm run ci` = check + build + Playwright; run `pnpm run playwright:install` once per machine. Register routes in `src/server/routes/index.ts` and components in `src/ui/App.tsx` by appending one line. The CLI is tested through `run()` in `src/cli/main.ts`.

## Requirement mapping

| R criterion | Owner | Requirement in this change |
| --- | --- | --- |
| R-001: first doc text visible under 2 s | `open-first-doc` | not in this change |
| R-001: no folder uses cwd; missing folder one-line error, non-zero; busy port next free port in one line | `app-toolchain` | "Folder argument", "Busy port fallback" |
| R-001: listens on 127.0.0.1 only; request log only 127.0.0.1; non-loopback socket fails | `app-toolchain` | "Loopback-only server", "Page loads end to end" |
| R-001: first doc is README.md or index.md | `open-first-doc` | not in this change |
| AD-09: opener seam so CI never opens a browser | `app-toolchain` | "Opener seam" |

## Cost

- forecast: M · sonnet · $3.66 · 13.4M tok (pooled n=12)
- actual: $0.96 · 2.4M tok · wave · sonnet×2 · workers 2 · reviewers 0 · calls 36 · end ctx 82k
- variance: -74 % (under)
- category: estimate
- reason: The toolchain slice cost far less than the pooled priors because the proposal pinned every decision and the pre-answered gates avoided stops.
