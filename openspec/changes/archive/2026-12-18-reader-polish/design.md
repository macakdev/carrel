# Design: reader-polish

## Context

See proposal.md (Why). Board Reader.Main (variant A, AD-32) and Reader.Narrow. Existing: `src/ui/Shell.tsx` (header, panels, tree fetch), `src/ui/Tree.tsx` (rows with a text twisty, no icons), `src/ui/Doc.tsx` (state machine, fetch of `/api/doc?linked=0` then `linked=only`), `src/ui/Outline.tsx`, `src/ui/rich.ts` (`getMermaid`, Mermaid default and dark themes), `src/server/routes/doc.ts`, `src/core/doc-index.ts` (`parseDoc`: title and links). Gates: G2 no dependency, G5 no network (fonts stay the system stacks), G7 boards exist.

## Goals / Non-Goals

**Goals:** the board's header, tree, meta line, outline counts, themed Mermaid, the tab title, at 1280 and 799 px.
**Non-Goals:** data or behaviour behind the slots (changed dots, folder dropdown, notes tray), Mermaid zoom, previous/next keys.

## Decisions

1. **Meta from the server.** `src/core/doc-meta.ts` exports `wordCount(src)` (strip frontmatter with `splitFrontmatter`, count whitespace tokens with a letter or digit). `doc.ts` adds `title` (`parseDoc(...).title`), `mtime` (`stat` of `inside.real`), `words` and `linksOut` (size of the set of `parseDoc` link targets) to the full response only.
2. **One meta object in the UI.** `Doc` keeps `meta` from the response and the Linked-from total from the second fetch, renders the meta line itself and reports `{ title, linkedFrom, linksOut } | null` through `onMeta`. `Shell` stores it, passes the counts to `Outline` and sets `document.title`.
3. **Meta line** (`div.doc-meta`, above the `article`): path as `a / b / c.md` in the mono stack, "updated …" from `src/ui/age.ts` (`ageLabel(mtime, now)`, re-rendered each minute) and "N words" (`toLocaleString("en-US")`). It shares the article's column rule (`max-width: max(44em, 84%)`, same side padding). `article > h1:first-child` loses its top margin and the article's top padding shrinks, so the H1 sits under the line.
4. **Folder button**: `button.folder-button` with `aria-label="Folder: <name>"`, `disabled` but styled like an enabled control, without `aria-haspopup`. Tab skips a disabled button, so a keyboard user never reaches a control that has no action.
5. **Tree**: inline SVG icons (file; folder, with a second line when open as in the board) replace the text twisty; `span.changed-slot[aria-hidden]` at the end of file rows, empty, `margin-left: auto`. ARIA roles and keys are unchanged.
6. **Outline counts**: `div.outline-counts` after the list: "Linked from N" is an `a` to `#linked-from` that scrolls the section into view (the section gets `id="linked-from"`), "Links out N" is a `span`. "Linked from" shows once the second fetch has answered.
7. **Mermaid**: `getMermaid` reads `--text`, `--bg`, `--border`, `--surface`, `--link`, `--muted` from the computed style of `<html>` and initialises `theme: "base"` with `themeVariables` (`primaryColor` surface, `primaryBorderColor` text-2, `primaryTextColor` text, `lineColor` muted, `background` bg, `fontFamily` inherit). The existing `watchTheme` redraw already re-initialises, so the new colours follow the toggle. Mermaid derives shades with colour maths, so the variables are resolved hex values, not `var()`.
8. **Tab title**: an effect in `Shell` sets `document.title` to `<title> · <folder>`, or the folder name, or `carrel` until `/api/tree` answered.
9. **Narrow (799 px)**: the existing overlays stay (IN-034). The folder button shows its name with an ellipsis (it takes over the old `.folder` rule), the meta line wraps, the counts appear in the outline overlay.
10. **Tests**: `test/doc-meta.test.ts` (words), `test/doc-api.test.ts` (fields), `test/age.test.ts`, `e2e/reader-polish.spec.ts` (structure at both widths, title on navigation, Mermaid colours per theme, screenshots `reader-polish-1280.png`, `reader-polish-799.png`, dark variants). Existing e2e specs that read the old `.folder` span or the twisty are updated in the same task.

## Risks / Trade-offs

- [Word count differs from a real prose count (code, tables)] -> labelled "words", approximate by design; one tokenizer.
- [Mermaid `base` theme looks different from `default`] -> that is the point; checked in both themes by screenshot.
- [Age text is stale between reloads] -> re-rendered every minute; a file change reloads the doc with a new `mtime`.

## Migration Plan

None. Rollback is reverting the commit.

## Agent decisions

- The folder button is a `disabled` button, not a working one: a dropdown with one entry would be behaviour for `several-folders`. Alternative: an enabled button that does nothing; rejected (a control that does nothing is worse for keyboard and screen-reader users).
- Link counts live only in the outline, as the board draws; a document without headings shows no counts. Alternative: show them in a doc-level line; rejected (not on the board).
- Words are counted as tokens, with no Markdown parse, for speed on large folders.
- "Linked from N" in the outline is a `button` that scrolls to the section, not an `a` to `#linked-from` (decision 6): Biome's `useValidAnchor` rejects an anchor with a scripting click, and a real hash link would be taken by the router. The section still has `id="linked-from"`.
- Links out counts distinct link targets in the document (a target linked twice counts once).
- Mermaid also gets `darkMode` from the theme and the palette's variables for sequence-diagram colours, beyond the six in decision 7, so other diagram types do not fall back to the purple.
- Added `e2e/fixtures/reader/` (README plus two guides) for the new spec; no existing fixture changed.

## Measured values

None (no time target in this change).

## Evidence

- e2e/screenshots/reader-polish-1280.png: 1280 px light, three zones, folder button in the header, file and folder icons in the tree, path / age / words above the title, themed Mermaid, outline with Linked from 2 and Links out 2; matches Reader.Main
- e2e/screenshots/reader-polish-1280-dark.png: same in the dark theme, Mermaid redrawn with the dark surface and text
- e2e/screenshots/reader-polish-799.png: 799 px, tree and outline folded, folder button with name, meta line aligned with the title; matches Reader.Narrow
- e2e/screenshots/reader-polish-799-outline.png: 799 px with the outline overlay open, counts at its end (IN-034)
- e2e/screenshots/reader-polish-799-dark.png: 799 px dark theme with the redrawn diagram

## Verification

Nothing the owner verifies after archive.

## For CLAUDE.md

`/api/doc` also returns `title`, `mtime`, `words`, `linksOut` (`src/core/doc-meta.ts`). The tab title is set in `Shell.tsx`; Mermaid takes its colours from the CSS variables in `getMermaid` (`src/ui/rich.ts`). Slots for changed dots (`.changed-slot`) and the folder dropdown (`.folder-button`) are empty.

## Requirement mapping

| R criterion | Owner | Requirement in this change |
| --- | --- | --- |
| R-020: the chosen variant is Current and the board-gap rows are closed | `reader-polish` | "Folder button in the header", "Tree icons and the changed-dot slot", "Path, age and words above the title", "Link counts in the outline", "Mermaid in the palette" |
| R-020: screenshots match the boards at 1280 and 799 px | `reader-polish` | "Two widths" |
| R-020: the tab title is "<doc title> · <folder name>" | `reader-polish` | "Tab title", "Doc metadata in the doc API" |
| R-004: Mermaid is drawn, measure stays 65-80 characters | `render-rich` | "Mermaid in the palette" (colours only; the measure rule in `doc.css` is not changed) |

## Cost

- forecast: M · sonnet · visible · $1.11 · 2.9M tok (project n=8)
- actual: $1.70 · 5.9M tok · wave · sonnet×2 · workers 2 · reviewers 2 · calls 73 · end ctx 113k
- variance: +53 % (over)
- category: rework
- reason: A second review was needed after the rebase moved the head, and the old e2e specs and a new fixture had to be updated for the new tree markup.
