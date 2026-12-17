# Design: read-only-security

## Context

After `render-markdown`: `src/server/app.ts` has a Host middleware and a static UI handler; `src/server/jail.ts` has `resolveInside` used by `routes/doc.ts` and `routes/asset.ts`; `src/core/render.ts` sanitizes with `sanitize-html`. `src/cli/opener.ts` writes a log file (test hook `CARREL_OPENER=log:`). Biome 2 supports GritQL plugins and per-path `overrides`.

Gates: G2 none (no dependency; the lint rule is a Biome plugin, Playwright hooks are built in), G3 none (corpus is written for the test, no real docs), G5 none (nothing writes into a served folder).

## Goals / Non-Goals

**Goals:** make AD-03 enforced and testable: method, Host, jail, lint barrier, untouched fixtures, hostile corpus.

**Non-Goals:** the lock file (`tab-reuse`), new features, a CSP header for the UI.

## Decisions

1. **Method middleware** in `createApp` after the Host check: `if (c.req.method !== "GET") return c.text("Method Not Allowed", 405, { allow: "GET" })`. HEAD is refused too (the brief says GET only; nothing in carrel uses HEAD).
2. **UI path**: `decodeURIComponent` in the static handler can throw on `%zz`; wrap it and answer 400. The jail there already compares the resolved path with `uiDir`.
3. **Lint rule**: `lint/no-fs-write.grit` (GritQL) matches a call `name(...)` or `x.name(...)` where `name` is one of the fs write functions; registered in `biome.json` under `overrides` with `includes: ["src/**", "!src/server/session/**"]`. Tests, e2e and scripts may write (they build fixtures in temp folders). `src/server/session/` is the one place for writes (the later lock file), the rule's name in messages says so.
4. **Opener log**: the `log:` test hook is the only write in `src/`; it moves to `src/server/session/log-opener.ts` (`appendUrl(file, url)`), imported by `opener.ts`. Behaviour is the same.
5. **Fixture check**: `e2e/global.ts` is a Playwright `globalSetup` that snapshots `e2e/fixtures/` with `snapshot()` from `e2e/fixture.ts` (content sha256 and mtimeMs of every file and folder) and returns a teardown that snapshots again and throws, naming the first differing lines, when they differ. `playwright.config.ts` sets `globalSetup`. The existing per-test `snapshot` assertions stay.
6. **Corpus**: `test/corpus/*.md` (script-tag, event-handlers, js-links, embeds, image-escapes, nested-html). `test/hostile.test.ts` reads each file, renders it, and asserts the rule of the spec with regexes on the HTML (tag and attribute names, schemes). A second block copies the corpus into a temp folder next to an outside `secret.md`, adds symlinks (`link.md` to the secret, `out` folder), serves it with `createApp` and requests every document through `/api/doc`, plus the escape and symlink paths, plus non-GET and bad Host.
7. **Planted-write proof**: the lint rule is checked once by a unit test that runs `biome lint` over a temp file under a temp `src/` layout? Rejected, too heavy; instead the task runs the planted write by hand (V1) and the result goes to Measured values. The rule stays pinned by the biome run in `pnpm run ci` (the opener would fail it).

## Risks / Trade-offs

- [GritQL matches by function name, an aliased import or `fs[name]` escapes it] -> accepted; the rule is a guard against accidents, the real promise is also tested by the fixture hash check.
- [Playwright teardown mtime check is brittle if a tool touches fixtures] -> it reports the file; a touch is a bug by the promise.

## Migration Plan

None. Rollback is reverting the commit.

## Agent decisions

- Lint implemented as a Biome GritQL plugin, not a custom script or ESLint. Alternative: ESLint `no-restricted-syntax`; rejected, a new dependency (G2) and a second linter.
- Rule scoped to `src/` (not tests, e2e, scripts). Alternative: forbid everywhere; rejected, tests must create fixtures in temp folders.
- The opener log write moves into `src/server/session/` rather than the rule being relaxed for `src/cli`. Alternative: widen the exception; rejected, the brief names `src/server/session` only.
- HEAD is refused with 405. Alternative: allow HEAD; rejected, brief says GET only.
- Corpus is kept as `.md` files in `test/corpus/` (not inline strings) so new hostile documents are one file.

## Measured values

- Planted `writeFileSync` in `src/core/plant.ts`: `biome lint src` fails with "File system write APIs are only allowed in src/server/session"; plant removed.
- Touching a fixture file (mtime +5 s) during a Playwright run: the globalSetup teardown throws "e2e/fixtures changed during the e2e run"; reverted.
- `pnpm run ci`: pass (51+17 Vitest tests, 3 e2e).

## Verification

## For CLAUDE.md

Writes to disk are allowed only in `src/server/session/` (Biome GritQL rule `lint/no-fs-write.grit`). The e2e run fails if `e2e/fixtures/` changes (`e2e/global.ts`). Hostile Markdown goes in `test/corpus/`.

## Requirement mapping (R-009)

- "Only GET for content; fixtures unchanged; lint forbids fs write APIs": requirements Only GET is served, No writes outside the session folder, Fixtures unchanged by the e2e run.
- "../ and symlinks leaving the root are refused; the Host header is checked": requirement Host and path checks.
- "A hostile-Markdown corpus is sanitised": requirement Hostile Markdown is sanitised.

## Cost

- forecast: M · sonnet · $3.65 · 12.8M tok (pooled n=14)
- actual: $0.69 · 1.8M tok · wave · sonnet×2 · workers 2 · reviewers 0 · calls 29 · end ctx 76k
- variance: -81 % (under)
- category: estimate
- reason: The change was cheaper than the pooled priors because the guards were small and the proposal pinned the design, so no gate or rework occurred.
