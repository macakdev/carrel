# Tasks

Per-task check: `pnpm run check` (ship.ci_task) plus the command named in the task. Full `pnpm run ci` once after the last task. Line ranges are hints and shift after earlier edits. The worktree has no `node_modules`: run `pnpm install --frozen-lockfile` first (and `pnpm run playwright:install` if Chromium is missing).

## 1. Core

- [x] 1.1 Create `src/core/links.ts` exporting `resolveLink(docPath, href)` as in `specs/doc-links/spec.md` "Link resolution" (reuse `resolveHref` from `src/core/doc-index.ts`, about 40-55; scheme test first, then NUL/backslash/empty -> `outside`). Create `test/links.test.ts` with the spec's three scenarios plus percent-encoded names and a `mailto:`. Check: `pnpm run check`.
- [x] 1.2 In `src/core/render.ts`: add the `doc_links` core rule (about after the `task_lists` rule, line 80-95) and an `opts: { exists?: (path: string) => boolean }` third parameter to `renderMarkdown` (about 118-133), passed to the rule through `md.render(body, env)`; widen `SANITIZE` (about 12-45) with `a: target, rel`, `span: class, title`, `allowedClasses.span`; extend `transformTags` with `a` as design decision 4. Extend `test/render.test.ts`: rewritten href with and without anchor, broken span text/icon/title and no `a`, external `target`/`rel`, author `target` removed, `javascript:` link, nested emphasis inside a broken link. Check: `pnpm run check`.

## 2. Server

- [x] 2.1 In `src/server/routes/doc.ts` (the `app.get("/")` handler, about 12-30): after reading `src`, call `parseDoc(inside.rel, src)` from `src/core/doc-index.ts`, check each distinct `links[].target` with `resolveInside(base, target)` and `isMarkdown`, and pass `{ exists }` to `renderMarkdown`. Extend `test/doc-api.test.ts`: existing and missing target, ignored folder `.hidden/a.md`, `pic.png` that exists, a symlink leaving the root, a link with `../` from a subfolder; the folder's files and mtimes unchanged. Check: `pnpm run check`.

## 3. UI

- [x] 3.1 In `src/ui/router.ts`: `navigate(path, hash = "")` and `currentHash()` (about 22-30). In `src/ui/Shell.tsx` hold the hash next to the path and pass `hash` to `Doc`. In `src/ui/Doc.tsx`: the delegated `onClick` on the `article` (design decision 6) and the scroll effect (decision 8, `getElementById(...).scrollIntoView()` after the HTML is set and on hash change). Add `.broken-link` and `.broken-note` to `src/ui/doc.css` (decision 9). Check: `pnpm run check`, then `pnpm run build` in a slot.

## 4. Tests of the whole

- [x] 4.1 Create the fixture `e2e/fixtures/links/` (`README.md` with `[second](docs/second.md#deep-section)`, a missing link, an external `https://example.com/` link, `[up](docs/../README.md)`; `docs/second.md` with enough text before a `## Deep section` heading to scroll and `[back](../README.md)`) and `e2e/doc-links.spec.ts` as design decision 10, with the screenshot `e2e/screenshots/broken-link.png`. Check: `pnpm run build`, then `pnpm exec playwright test e2e/doc-links.spec.ts` in a slot.

## 5. Closing

- [x] 5.1 Run the full `pnpm run ci` through `ship-check.sh`; write Measured values (none expected) and Evidence in `design.md`; verify each requirement of `specs/doc-links/spec.md` has a test.
