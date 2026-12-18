# Tasks

Per-task check: `pnpm run check` (ship.ci_task) plus the command named in the task. Full `pnpm run ci` once after the last task. Line ranges are hints. The worktree may need `pnpm install --frozen-lockfile` first.

## 1. Doc metadata

- [x] 1.1 Create `src/core/doc-meta.ts` with `wordCount(src)` (uses `splitFrontmatter` from `src/core/anchors.ts`). Create `test/doc-meta.test.ts`. Check: `pnpm run check`.
- [x] 1.2 `src/server/routes/doc.ts` (`docRoute`, the full response about 76-84): add `title`, `mtime` (`stat` from `node:fs/promises` on `inside.real`), `words`, `linksOut`. Extend `test/doc-api.test.ts` with the scenario "Meta fields". Check: `pnpm run check`.

## 2. Header, tree, outline

- [x] 2.1 `src/ui/Shell.tsx` (`Shell`, header about 123-124 where `span.folder` is): replace by `button.folder-button` (decision 4); style it in `src/ui/shell.css` (`.folder` rule about 70-76 and the narrow `.folder` rule about 280). Check: `pnpm run check`.
- [x] 2.2 `src/ui/Tree.tsx` (`renderNode`, about 90-147): add the icons and the `.changed-slot`, drop the `.twisty` span; style `.row` icons and the slot in `src/ui/shell.css` (`.row` about 295-340, `.twisty` rule removed). Check: `pnpm run check`.
- [x] 2.3 `src/ui/Outline.tsx` (`Outline`, about 85-118): add the `counts` prop and `div.outline-counts`; `src/ui/LinkedFrom.tsx` (`section`, about 27): add `id="linked-from"`; style in `src/ui/shell.css`. Check: `pnpm run check`.

## 3. Meta line and title

- [x] 3.1 Create `src/ui/age.ts` (`ageLabel(mtime, now)`) and `test/age.test.ts`. Check: `pnpm run check`.
- [x] 3.2 `src/ui/Doc.tsx` (`Doc`, `load` about 86-120, the final return about 206-211): keep `meta` from the response, render `div.doc-meta` before the `article`, call the new `onMeta` prop (null for empty, missing, gone and failed states, with the Linked-from total once known). `src/ui/doc.css` (`article` about 56-65): `.doc-meta` rules, H1 first-child margin, smaller article top padding; `src/ui/shell.css` `.shell > main` top padding. Check: `pnpm run check`.
- [x] 3.3 `src/ui/Shell.tsx` (`Shell`): store the meta from `onMeta`, pass counts to `Outline`, add the tab-title effect (decision 8). Update existing e2e specs that read `.folder` or the twisty (`grep -n "folder\|twisty" e2e/*.ts`). Check: `pnpm run check`.

## 4. Mermaid

- [x] 4.1 `src/ui/rich.ts` (`getMermaid`, about 124-136): theme `base` with `themeVariables` from the computed CSS variables (decision 7); keep `systemDark` only if still used. Check: `pnpm run check`.

## 5. E2E and screenshots

- [x] 5.1 Create `e2e/reader-polish.spec.ts` (decision 10) with screenshots into `e2e/screenshots/`; fix other e2e specs the new markup breaks. Check: `pnpm run build`, then `pnpm exec playwright test e2e/reader-polish.spec.ts` in a slot; scope run of the touched specs before the full checks.
