# Proposal: app-toolchain

## Why

R-001 asks that `carrel [folder]` serves a folder on loopback. The repo is a green skeleton (TypeScript, Vitest, a version stub), so every later change lacks a server, a UI build, a browser test harness and a CLI that can start. This change builds that base so the following changes (scanning, rendering, tree, tab reuse) only append routes and components. It serves three R-001 criteria: no folder given uses the current directory, a missing folder gives a one-line error, a busy port moves to the next free port (one line); and the loopback-only criterion (AD-03). The "first doc in under 2 s" and "first doc opened" criteria belong to `open-first-doc`.

## What Changes

- Pin current versions of Hono with `@hono/node-server`, Preact, Vite, Biome and Playwright, after reading their current docs.
- `src/server/`: a Hono app that binds 127.0.0.1 only, falls back to the next free port, serves the built UI, checks the Host header, and has a one-line route index (`server/routes/index.ts`).
- `src/ui/`: a Preact placeholder page that loads (`ui/App.tsx` is the one-line component registry), built by Vite into `dist/ui`.
- `src/cli/`: arguments (folder, default current directory), a one-line error and non-zero exit for a missing folder, the opener seam (`--no-open`, `CARREL_OPENER=log:<file>`), and the printed URL.
- Test tooling: `playwright.config.ts` (`e2e/screenshots/` is already gitignored), a documented `playwright install chromium` task, a Playwright test that starts the built CLI with the opener logged, loads the printed URL and takes a screenshot.
- `pnpm run ci` becomes check (typecheck, lint, Vitest) + build + Playwright.

## Out of scope

- No scanning, rendering or tree.
- No tab reuse.
- No packaging or release.
- No real doc content (a placeholder page is enough).

## Capabilities

### New Capabilities

- `app-toolchain`: the runnable app base: CLI start-up and errors, the loopback-only server, the opener seam, the UI build and the checks that prove them.

### Modified Capabilities

(none)

## Impact

- Requirements: R-001 (the criteria "no folder / missing folder / busy port" and "listens on 127.0.0.1 only"; the two criteria owned by `open-first-doc` stay with it).
- Decisions: AD-01, AD-02, AD-03, AD-09.
- Boards: no board.
- Code: `package.json`, `pnpm-lock.yaml`, new `src/server/`, `src/ui/`, `src/cli/*`, `vite.config.ts`, `playwright.config.ts`, `biome.json`, `e2e/`, `test/`; `product/` is not touched.
- Verification: V1 (`pnpm run ci` green; unit tests for the missing-folder and busy-port messages; a server test that a non-loopback socket cannot connect).
