# Design: open-first-doc

## Context

See proposal.md (Why). After `app-toolchain`, `src/` holds `cli/`, `server/` (`app.ts`, `listen.ts`, `routes/index.ts` as the one-line route registry), `ui/` (`App.tsx` as the component registry) and `core/version.ts`. `createApp({ root, uiDir })` already receives the served folder as `root`. `e2e/start.spec.ts` expects the placeholder heading `carrel` and the fixture `e2e/fixtures/basic/README.md`.

Gates: G2 (markdown-it is on the allowed list; `@types/markdown-it` is its dev type package; nothing else is added), G3 (the 200-file fixture is generated into a temp folder, no real docs are read), G5 (no network, no write into the served folder).

## Goals / Non-Goals

**Goals:** folder to first-document text in the browser under 2 s, measured; a first-doc rule that is tested.

**Non-Goals:** tree, outline, links, sanitizer, highlighting, Mermaid, watching, caching.

## Decisions

1. **Scan** (`src/core/scan.ts`, `scan(root): Promise<string[]>`): recursive `readdir` with `withFileTypes`, skipping names starting with `.` and `node_modules` for directories; keeps `.md` and `.markdown` files (case-insensitive extension); symlinks are not followed (a `Dirent` that is a symlink is skipped), which also keeps the walk inside the root. Tree order: in each folder subfolders first, then files, each sorted by plain code-unit comparison (deterministic across machines). Returns root-relative paths with `/`. No caching (AD-05): each request that needs the list scans again; for 200 files this is a few milliseconds.
2. **First document** (`src/core/first-doc.ts`, `firstDoc(paths: string[]): string | undefined`): pure function over the scan list. Case-insensitive match of `readme.md`, then `index.md`, among root-level entries (no `/`), else `paths[0]`. Pure so unit tests need no disk.
3. **Render** (`src/core/render.ts`, `renderMarkdown(src): string`): one module-level `markdown-it` instance with `html: false` (raw HTML is escaped, so no sanitizer is needed yet; the brief puts a sanitizer out of scope), `linkify: false`, no plugins. The instance is created once.
4. **API** (`src/server/routes/doc.ts`, `docRoute(root)` returning a Hono sub-app registered as `routes.route("/doc", docRoute(root))`): since `routes` is currently a static `new Hono()` without the root, `routes/index.ts` becomes `export function createRoutes(opts: { root }): Hono` and `app.ts` calls it; the one-line registration convention stays. `GET /doc?path=`: no `path` runs `scan` + `firstDoc` (404 `{ error: "no markdown" }` when none). With `path`: reject NUL bytes and an absolute path (400), `resolve(root, path)`, require it to equal or sit under `root + sep` (400), require a Markdown extension (400), require that no segment is a dot directory or `node_modules` (400), then `readFile` (404 when missing). A symlink in the path is resolved with `realpath` and rechecked against the real root. The response is JSON `{ path, html }`.
5. **First-document request without a path.** The brief only names `/api/doc?path=`; the page needs to learn which document is first. Rather than a second route, `/api/doc` without `path` returns the first document and its `path`. Alternative: `/api/first`; rejected, it adds a route for the same data.
6. **UI** (`src/ui/Doc.tsx`): a Preact component that fetches `/api/doc` once, shows the HTML through `dangerouslySetInnerHTML` (the server escapes raw HTML; AD-04) in `<article data-testid="doc">`, and on 404 shows the sentence "No Markdown files found in this folder." in a `<p>`. `App.tsx` renders `<Doc />` in `<main>`, replacing the placeholder heading. No styling beyond the browser default (the design contract in 04-Design.md is for later changes).
7. **Fixture and timing e2e.** `e2e/fixture.ts` exports `makeFixture(dir)`: 200 Markdown files (`README.md` with a unique line `First document marker`, then 199 files spread over 10 folders, each with a heading and a few paragraphs) and `snapshot(dir)` (recursive hash + mtime listing, replacing the flat version in `start.spec.ts`). `e2e/first-doc.spec.ts`: five runs; each starts the built CLI (`dist/cli/main.js`, `--port 0`, `CARREL_OPENER=log:<file>`) with the clock started before `spawn`, waits for the URL in the log, opens a page in a fresh browser context, waits for the marker text, records the elapsed time, kills the child; asserts the median < 2000 ms, prints all five, and asserts `snapshot` is unchanged. One warm-up of the browser (launch) happens before timing starts, because browser launch is the test harness, not carrel. `start.spec.ts` is updated to expect the text of `e2e/fixtures/basic/README.md` instead of the `carrel` heading.
8. **Unit tests** (`test/`): `scan.test.ts` (ignored directories, tree order, extensions, symlink not followed), `first-doc.test.ts` (README wins over index.md, index.md over others, case-insensitive, nested README not special, none gives undefined), `render.test.ts` (heading, escaped raw HTML), `doc-api.test.ts` (first doc without path, explicit path, `..` and absolute path 400, non-Markdown 400, dot directory 400, missing 404, empty folder 404), using temp folders and `createApp`.
9. **Dependencies.** `markdown-it` (runtime) and `@types/markdown-it` (dev), versions pinned at apply time after reading the current docs with Context7. No other package.

## Risks / Trade-offs

- [The 2 s budget includes Node start and the Chromium page load] -> the server does almost nothing; the UI bundle is small; measured at apply time and written to Measured values. If the median is near the limit, report it rather than loosen the test.
- [Raw HTML disabled changes what a document shows] -> acceptable for this slice; the sanitizer change decides the later behaviour.
- [A scan per request is wasteful at 10,000 files] -> out of scope; `spike-scale-10k` and later changes introduce the in-memory index (AD-05).

## Migration Plan

None. Rollback is reverting the commit; `product/` is untouched.

## Agent decisions

- `/api/doc` without `path` returns the first document (no `/api/first`). Alternative: a second route; rejected.
- Tree order: subfolders before files, each sorted by code-unit order. Alternative: files first or locale order; rejected, folders-first matches the file tree the next change draws and code-unit order is machine-independent.
- README.md/index.md are matched at the root only, case-insensitively. Alternative: any depth; rejected, "first doc" is about the folder served.
- `html: false` in markdown-it instead of a sanitizer. Alternative: allow HTML; rejected, a sanitizer is out of scope and G5 forbids unsafe content paths.
- The 200-file fixture is generated at test time into a temp folder, not committed. Alternative: commit 200 files; rejected, noise in the repo and the hash check works on a temp folder equally.
- `routes/index.ts` becomes a factory taking `root`; this is a small change of the registry from `app-toolchain`, needed because routes now read the folder.

## Measured values

- First-doc e2e (spawn to marker text, 200-file fixture, built package): 157, 112, 130, 130, 129 ms; median 130 ms (limit 2000 ms).
- UI bundle: dist/ui/assets/index-DIMI7hdh.js 14.35 kB (6.11 kB gzip).
- `markdown-it` ^15.1.0, `@types/markdown-it` ^14.2.0.

## Evidence

- e2e/screenshots/start.png: page of the basic fixture showing the text of its README.md

## Verification

## For CLAUDE.md

`createRoutes({ root })` in `src/server/routes/index.ts` registers routes; `/api/doc` without `path` is the first document. Tree order is subfolders first, then files, by code-unit order. The timing e2e generates its 200-file fixture in a temp folder.

## Requirement mapping

| R criterion | Owner | Requirement in this change |
| --- | --- | --- |
| R-001: first doc text visible < 2 s (median of 5, 200-file fixture, built package) | `open-first-doc` | "Time to first document", "Page shows the first document", "Folder scan", "Document API", "Plain render" |
| R-001: first doc is README.md or index.md if present, else first in tree order | `open-first-doc` | "First document choice", "Folder scan" |
| R-001: no folder / missing folder / busy port | `app-toolchain` | not in this change |
| R-001: listens on 127.0.0.1 only | `app-toolchain` | not in this change ("Page loads end to end" is modified only to say the page shows the first document) |
| AD-04: Markdown rendered on the server | `open-first-doc` | "Plain render", "Document API" |
| AD-05: all state in memory | `open-first-doc` | "Folder scan" (no cache, no write) |

## Cost

- forecast: M · sonnet · $3.65 · 12.8M tok (pooled n=13)
- actual: $0.95 · 2.1M tok · wave · sonnet×2 · workers 2 · reviewers 1 · calls 34 · end ctx 78k
- variance: -74 % (under)
- category: estimate
- reason: The slice cost far less than the pooled priors because the proposal pinned the design and no gate stopped the workers.
