# Design: outline-panel

## Context

See proposal.md (Why). Existing: `src/core/render.ts` (markdown-it instance `md` with `html: true`, the core rule `heading_ids` that gives every heading a slug id with `-1`, `-2` for duplicates, `splitFrontmatter`), `src/server/routes/doc.ts` (`/api/doc` returns `{ path, html }`), `src/ui/Doc.tsx` (fetches the document, scrolls to the hash after load), `src/ui/Shell.tsx` (grid with an empty `<aside aria-label="On this page">` in the right column, 12.5rem wide), `src/ui/router.ts` (`navigate(path, hash)`, `currentHash()`). `src/core/doc-index.ts` has its own `parseDoc` with headings (`level`, `text`) but no ids and a markdown-it instance with `html: false`, so it cannot give the ids the render writes.

Board Reader.Main, column "On this page": small caps label, one link per heading with 4px vertical padding, the current one weight 600 and `--text` colour, the others `--text-2`, a footer with word count and link counts (not part of this change: it belongs to later changes, R-009 and R-006). Design Principles 3 (real `<a href>`, URL holds doc and heading) and 5 (state not by colour alone) apply.

Gates: G2 no new dependency (markdown-it, Preact only), G5 no network and no write, G7 does not trigger (board Reader.Main is drawn and consistent with R-005).

## Goals / Non-Goals

**Goals:** a nested h1-h4 outline in the right zone, click to scroll, the current heading highlighted by scroll position, nothing when there are no headings, ids identical to the rendered ones because both come from one place.

**Non-Goals:** narrow-layout folding, keyboard search, live updates, the word count and link counts under the outline, a smooth-scroll animation, outline for h5/h6.

## Decisions

1. **`outlineOf(src)` lives in `render.ts`, not in `doc-index.ts`.** Alternatives: extend `parseDoc` (rejected: its parse uses `html: false`, so a heading written as raw HTML and sanitized into an `h2` would differ, and it has no `heading_ids` pass, so ids would be computed a second time and could drift); derive the outline in the browser from the rendered `h1-h4` elements (rejected: the brief names the parse in core, and the browser would read the DOM of server-trusted HTML to rebuild what the server knows). `outlineOf` strips frontmatter with `splitFrontmatter`, calls `md.parse(body, {})` (which runs the core rules, so `heading_ids` has set `id` on each `heading_open`), and collects `heading_open` tokens with `tag` `h1`-`h4`: `level` from the tag, `id` from `attrGet("id")`, `text` from the next `inline` token (text and code children, as `inlineText` in `doc-index.ts` does). Raw HTML headings are html_block tokens and not listed; that is consistent with the ids (they have none).
2. **API shape.** `/api/doc` returns `{ path, html, outline }` with `outline: { level, text, id }[]`. It is the same request, no extra route, nothing for the jail to check.
3. **State flow.** `Doc` gets an `onLoaded(outline)` callback next to `onResolved`; `Shell` keeps `outline` in state, clears it when the path changes (so a stale outline is never shown with a new document while the fetch is in flight) and renders `<Outline>` in the right zone. Alternative: lift the fetch into `Shell`; rejected, `Doc` owns the fetch and its race guard (`latest`).
4. **`Outline.tsx` renders nothing for an empty list**, and `Shell` sets the `aside`'s `aria-label` only when the list is non-empty, so there is no named landmark (R-005 "hidden"). The grid keeps its three columns (the column is empty), so the document does not jump when navigating between a document with and without headings.
5. **Nesting by level.** The flat list is turned into a tree by a stack: an entry nests under the nearest previous entry with a smaller level; a missing level (h2 then h4) nests directly, no phantom entries. The tree is rendered as nested `ul`/`li`. Indentation by `padding-left` of 0.75rem per depth.
6. **Entries are real links** `<a href="/<path>#<id>">` (Principle 3). One delegated click handler (the same conditions as `onArticleClick` in `Doc.tsx`: primary button, no modifier) calls `navigate(path, id)` and `scrollIntoView()` on the heading itself (the Doc effect scrolls only when the hash changes, so a repeated click on the same entry still scrolls) and sets the current entry. The handler needs the document path: `Shell` passes `current` (path or resolved).
7. **Current heading by scroll position, no new dependency.** A `scroll` listener on `window` (passive) and a `resize` listener, coalesced with `requestAnimationFrame`, compute the active id: the last heading whose `getBoundingClientRect().top <= READING_LINE` (96px, below the sticky 56px header area and a margin); before the first heading the first entry. Alternative: `IntersectionObserver`; rejected, it reports crossings and needs bookkeeping of which headings are above the line for the highlight to stay right when scrolling fast; the cost of the scroll handler is one `getBoundingClientRect` per heading per frame, fine for hundreds of headings and measured by no target here. The headings are looked up once per outline (`document.getElementById(id)` after the document is in the DOM, in an effect keyed on the outline).
8. **Highlight is not colour alone:** `aria-current="location"`, `font-weight: 600` and `color: var(--text)` against `var(--text-2)` for the rest (matches the board and Principle 5). Focus ring comes from the global `:focus-visible`.
9. **The column is sticky:** `position: sticky; top: 0; max-height: 100vh; overflow-y: auto` on the outline so a long outline scrolls on its own and the current entry stays in view while the document scrolls (the board shows the column next to the article). The label "On this page" is a visible small-caps `span` as in the board. The existing `aside` keeps the landmark name "On this page" (the file-tree e2e asserts it) and carries it only while the outline is non-empty, so a document without headings has no element with that name.
10. **Tests.** `test/outline.test.ts` (levels, ids equal the render's ids for duplicates, frontmatter, fences, level 5, empty); `test/doc-api.test.ts` extended for the `outline` field; `e2e/outline.spec.ts` on `e2e/fixtures/outline/` (a `README.md` with several h1-h4 and enough text to scroll, plus `plain.md` without headings): the outline has the expected nested entries, a click scrolls the heading into the viewport, sets `aria-current` and the URL hash, scrolling to a later section moves `aria-current`, `plain.md` has no "On this page"; the fixture is byte-identical after the run; screenshot `e2e/screenshots/outline-panel.png`.
11. **No new dependency.** G2 does not trigger.

## Risks / Trade-offs

- [Two parses of the document on one request (the existing link scan with `parseDoc`, the render, now `outlineOf`)] -> each is linear in the document size; `outlineOf` could reuse the render's token stream, but `renderMarkdown` returns a string and its signature is used widely; revisit if a measured request time says so (the 2 s first-document target is measured by the existing e2e).
- [A heading's text with inline markup shows its plain text] -> intended, same as the browser's own accessible name.
- [`scroll` listener runs on every frame during scrolling] -> coalesced to one `requestAnimationFrame` per frame, a read-only loop over headings.

## Migration Plan

None. Rollback is reverting the commit.

## Agent decisions

- `outlineOf` is in `render.ts` and uses the render's markdown-it instance. Alternative: `parseDoc` in `doc-index.ts`; rejected, ids could drift from the rendered ones (decision 1).
- The `aside` stays the landmark, named only while there are headings. Alternative: a `nav` named "On this page"; rejected, the file-tree e2e already asserts the complementary landmark and changing that test buys nothing.
- `biome.json` now ignores `.claude/ship`: Biome (vcs disabled) otherwise formatted the gitignored pack and forecast files under `.claude/ship/`, so `pnpm run check` failed on files that are not source.
- No `IntersectionObserver` (decision 7).
- The column keeps its width when there is no outline, so the layout does not shift between documents.
- Heading text taken from text and code inline children only (as `parseDoc` does); images or HTML in a heading drop out of the label.
- Reading line 96px from the top of the viewport; the board gives no number, and the header is not sticky, so this is only a comfortable offset below the top edge.

## Measured values

None (no time target in this change).

## Verification

Nothing the owner verifies after archive.

## Evidence

- e2e/screenshots/outline-panel.png: 1440x800, README of the outline fixture scrolled to `Nested two`; the right column shows the small-caps label "On this page" and seven entries, nested by level, with `Nested two` in heavier weight and darker text; matches Reader.Main's "On this page" column (label, link rows, current entry emphasised). Deviation: the board has a flat list and a footer with word and link counts; nesting is required by R-005 and the counts belong to later changes (both stated in Non-Goals).

## For CLAUDE.md

One line: `outlineOf(src)` in `src/core/render.ts` returns the h1-h4 outline with the render's heading ids; `/api/doc` returns it as `outline`; the panel is `src/ui/Outline.tsx`.

## Cost

- forecast: S · sonnet · inline · visible · $1.92 · 7.5M tok (priors)
- actual: $1.73 · 5.7M tok · inline · sonnet×1 · workers 0 · reviewers 1 · calls 49 · end ctx 150k
- variance: -10 % (ok)
- category: –
- reason: –
