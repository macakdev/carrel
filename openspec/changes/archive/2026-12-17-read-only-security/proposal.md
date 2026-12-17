## Why

Agent-written Markdown is untrusted and carrel's promise is that it never writes into the folder and refuses anything outside it (R-009, AD-03). The pieces exist but are not enforced as a whole: no method restriction, no lint barrier against fs writes, no check that the fixtures stay untouched, no hostile corpus. This change makes the promise checkable.

## What Changes

- Server middleware: only GET is served; any other method gets 405. The Host check and path jail already exist; both are pinned by tests, a malformed percent-escape in the UI path is refused with 400 instead of crashing.
- A Biome GritQL lint rule forbids fs write APIs under `src/` outside `src/server/session/`. The test-only opener log write moves into `src/server/session/`.
- A Playwright global setup/teardown hashes the fixture folders (content and mtimes) before and after the whole e2e run and fails on any difference.
- A hostile-Markdown corpus in `test/corpus/` (script tags, event handlers, `javascript:` links, path escapes, symlinks) is run through `renderMarkdown` and through the HTTP app.

## Out of scope

- Lock file implementation (`tab-reuse`).
- New features.

## Impact

- Requirement R-009 (all three criteria), decision AD-03. No board (no visible change).
- Files: `src/server/app.ts`, `src/server/session/`, `src/cli/opener.ts`, `biome.json`, `lint/no-fs-write.grit`, `playwright.config.ts`, `e2e/global.ts`, `test/corpus/`, `test/hostile.test.ts`, `test/server.test.ts`.

## Done when

See the scenarios in `specs/read-only-security/spec.md`: a non-GET, a bad Host, `../` and an outside symlink are refused, the corpus is sanitised, and the fixture hashes are unchanged after the e2e run.
