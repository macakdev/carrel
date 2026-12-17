# Tasks

Per-task check: `pnpm run check` (ship.ci_task) plus the command named in the task. Full `pnpm run ci` once after the last task. Line ranges are hints.

## 1. Server

- [x] 1.1 In `createApp` in `src/server/app.ts` (about lines 28-34) add the method middleware after the Host check (405, `allow: GET`) and wrap `decodeURIComponent` in the static handler (about line 38) to answer 400. Check: `test/server.test.ts` gets cases for POST/PUT/DELETE/HEAD (405) and `%zz` (400).

## 2. Lint barrier

- [x] 2.1 Create `src/server/session/log-opener.ts` exporting `appendUrl(file, url)` (the `appendFileSync` now in `makeOpener` in `src/cli/opener.ts`, about lines 8-12) and call it from `opener.ts`. Check: `test/cli.test.ts` green.
- [x] 2.2 Keep `lint/no-fs-write.grit` and the `overrides` entry in `biome.json`. Check: `pnpm run lint` green; planted `writeFileSync` in `src/core/scan.ts` makes it fail (remove the plant afterwards).

## 3. Fixture check

- [x] 3.1 Create `e2e/global.ts` (globalSetup returning a teardown comparing `snapshot("e2e/fixtures")` before and after) and register it as `globalSetup` in `playwright.config.ts`. Check: `pnpm run build && pnpm exec playwright test` green; a test that touches a fixture file makes the run fail (try once by hand, revert).

## 4. Hostile corpus

- [x] 4.1 Create `test/corpus/*.md` and `test/hostile.test.ts` (design decision 6): render check per document, HTTP check with copied folder, outside symlinks, `../`, non-GET and bad Host. Check: `pnpm exec vitest run test/hostile.test.ts`.

## 5. Final

- [x] 5.1 Full `pnpm run ci`.
