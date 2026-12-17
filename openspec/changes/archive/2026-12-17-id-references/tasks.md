# Tasks

Per-task check: `pnpm run check` (ship.ci_task) plus the command named in the task. Full `pnpm run ci` once after the last task. Line ranges are hints. The worktree may lack `node_modules`: `pnpm install --frozen-lockfile` first (and `pnpm run playwright:install` if Chromium is missing).

## 1. Core

- [x] 1.1 Create `src/core/anchors.ts` with `slug`, `makeSlugger()` and `splitFrontmatter` moved from `src/core/render.ts` (about 64-70, 138-143); `render.ts` imports them and re-exports `splitFrontmatter`; `heading_ids` (about 76-88) uses the slugger. Check: `pnpm run check` (existing render and outline tests stay green).
- [x] 1.2 Create `src/core/id-refs.ts` (`ID_RE`, `findDefs`, `refsOf`) and `test/id-refs.test.ts` with the scenarios of "ID detection and definitions" (heading and list-item definitions, code spans, fences, `PAD-11`, `R-`, `see-R-5`, link text, own definition, duplicate list-item anchors). Check: `pnpm run check`.
- [x] 1.3 In `src/core/doc-index.ts` (`parseDoc` about 66-90, `buildDocIndex` about 95-129): parse the body without frontmatter with the shared slugger, return `defs` and `ids` in `DocInfo`, build `DocIndex.defs`, ID edges in `outgoing`/`incoming`, `links.ids`, `unresolvedIds`. Add `resolveId` to `src/core/links.ts`. Extend `test/doc-index.test.ts` for "IDs count in the backlink index" (edge, no self edge, ambiguous to all candidates, unresolved counted) and the existing IDs test stays green. Check: `pnpm run check`.

## 2. Render

- [x] 2.1 In `src/core/render.ts`: the `id_refs` core rule (after `doc_links`, about 90-125), `opts.ids` on `renderMarkdown` (about 190-200), sanitizer `li: ["id"]` and `allowedClasses.span` additions (about 12-45). Extend `test/render.test.ts` for "IDs link to their definition" and "Unresolved and ambiguous IDs" plus code, heading, link text and no-resolver cases; run `test/hostile.test.ts` unchanged. Check: `pnpm run check`.

## 3. Server and UI

- [x] 3.1 Create `src/server/id-index.ts` (`createIdIndex(base)`, 5 s cached promise) and use it in `src/server/routes/doc.ts` (about 12-40) only when the source matches `ID_RE`; a build failure means no resolver. Extend `test/doc-api.test.ts` for "Index scope on the server" (cross-document link, no build for a document without an ID, ignored folders not indexed, folder unchanged). Check: `pnpm run check`.
- [x] 3.2 `src/ui/doc.css`: `.id-ambiguous`, `.id-candidates`. Check: `pnpm run check`, then `pnpm run build` in a slot.

## 4. Tests of the whole

- [x] 4.1 Create `e2e/fixtures/ids/` (a product-style folder as in design decision 8) and `e2e/id-references.spec.ts`: a resolved ID opens its definition in place and scrolls, an unresolved ID has the marker and is inert, an ambiguous ID shows both candidates, the fixture is byte-identical after the run; screenshot `e2e/screenshots/id-references.png`. Add a measured line for the ID index on the 10,000-file fixture to `test/doc-index-scale.test.ts` if it can reuse its generator without a long run. Check: `pnpm run build`, then `pnpm exec playwright test e2e/id-references.spec.ts` in a slot.

## 5. Closing

- [x] 5.1 Run the full `pnpm run ci` through `ship-check.sh`; write Measured values and Evidence in `design.md`; verify each requirement of `specs/id-references/spec.md` has a test.
