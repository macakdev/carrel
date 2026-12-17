# Tasks

Per-task check: `pnpm run check` (ship.ci_task) plus the command named in the task. Full `pnpm run ci` once after the last task. Line ranges are hints and shift after earlier edits.

## 1. Core and server

- [x] 1.1 In `src/core/render.ts` add `outlineOf(src)` as in `specs/outline-panel/spec.md` "Outline extraction" (after `renderMarkdown`; reuse `splitFrontmatter` and `md.parse`). Create `test/outline.test.ts`: levels 1-4 only, duplicate ids equal to the ids in `renderMarkdown` output, frontmatter and fenced headings excluded, inline code in heading text, empty document. Check: `pnpm run check`.
- [x] 1.2 In `src/server/routes/doc.ts` (the `c.json({ path, html })` return, about line 36) add `outline: outlineOf(src)`. Extend `test/doc-api.test.ts`: the `outline` field for a document with headings and `[]` for one without. Check: `pnpm run check`.

## 2. UI

- [x] 2.1 Create `src/ui/Outline.tsx`: tree from the flat list (design decision 5), nested `ul`/`li`, links `href="/<path>#<id>"`, delegated click (decision 6), the scroll-position highlight with `aria-current="location"` (decision 7), nothing for an empty list. Check: `pnpm run check`.
- [x] 2.2 In `src/ui/Doc.tsx` add `onLoaded(outline)`; in `src/ui/Shell.tsx` hold the outline, clear it on path change and render `<Outline>` in the right zone (only when non-empty); style the panel in `src/ui/shell.css` after the board (decisions 8 and 9). Check: `pnpm run check`, then `pnpm run build` in a slot.

## 3. Tests of the whole

- [x] 3.1 Create the fixture `e2e/fixtures/outline/` (`README.md` with h1, h2, h3 nested, h4, a second h2 and enough text between headings to scroll; `plain.md` with paragraphs only and a link from the README) and `e2e/outline.spec.ts` as design decision 10, with the screenshot `e2e/screenshots/outline-panel.png`. Check: `pnpm run build`, then `pnpm exec playwright test e2e/outline.spec.ts` in a slot.

## 4. Closing

- [x] 4.1 Run the full `pnpm run ci` through `ship-check.sh`; write Evidence in `design.md` after reading the screenshot against Reader.Main; verify each requirement of `specs/outline-panel/spec.md` has a test.
