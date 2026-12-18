# Design: copy-for-agent

## Context

`Doc.tsx` renders sanitised HTML into `<article ref>`; headings carry ids from the `heading_ids` rule in `src/core/render.ts`. `Shell.tsx` fetches `/api/tree` (`name`, `paths`). `src/ui/copy.ts` has `copyText` (async clipboard with a textarea fallback). The board Doc.NoteForAgent (variant A) shows a popover under the selection and a tray at the bottom right.

## Decisions

1. **Pure core in `notes.ts`.** `Note = { path, heading: string | null, quote, text }`; `loadNotes(folder)`, `saveNotes(folder, notes)`, `nearestHeadingId(article, range)`, `buildPrompt(notes)`, `refOf(note)`. Storage key `carrel-notes:<folder>`; `sessionStorage` only; a failing storage (private mode) degrades to in-memory notes.
2. **Nearest heading** from the selection range start: walk `article.querySelectorAll("h1,h2,h3,h4")` and keep the last one whose `compareDocumentPosition` says it precedes the range start; its `id`. No id, none above: path alone.
3. **Selection action.** `selectionchange` (debounced with requestAnimationFrame) shows a small "Note for agent" button near the end of the selection rect when the selection is non-collapsed and both ends are inside the article. The button is `position: fixed`, placed from `range.getBoundingClientRect()`. Mouse: pressing the button must not clear the selection, so it uses `onMouseDown` preventDefault and stores the range text and heading at open time.
4. **Keyboard.** Alt+N on `document` with a non-empty selection inside the article opens the popover (no extension of any existing shortcut; ⌘K stays search). Add note is ⌘↵ / Ctrl+↵; Escape cancels and returns focus to the article.
5. **Popover** as board: header `Note for agent · path#heading`, textarea, Cancel, Add note. Role `dialog`, label "Note for agent", textarea focused on open; it is a plain fixed element, not a modal.
6. **Tray** as board: header with title and count, collapse button, list, Clear, Copy prompt. `section aria-label="Notes for agent"`. Copy prompt calls `copyText(buildPrompt(notes))` and shows "Copied" for about 1.5 s. In a narrow window the tray keeps its bottom-right place, width `min(380px, 100vw - 32px)`.
7. **Folder key** comes from `Shell` as a `folder` prop of `Doc` (`tree.name`). The component renders nothing until the folder is known.
8. **Prompt format** (Markdown):

   ```
   Notes on the documents in <folder>:

   ## 1. <path>#<heading>
   > <quote line 1>
   > <quote line 2>

   <note>
   ```
   Quote lines are each prefixed with `> `; the note follows after a blank line.
9. **Styles** use the existing CSS variables for both themes; no new colour outside tokens, so AD-05 and the AA pins keep holding.

## Risks / Trade-offs

- Playwright reading the clipboard needs `clipboard-read` and `clipboard-write` granted on the test context (pre-answered, not G4).
- Selection rects across embedded Shiki or Mermaid blocks are fine; a selection that starts outside the article is ignored.

## Agent decisions

- Keyboard shortcut Alt+N: the brief asks for "a shortcut" without naming one; Alt+N is unused in the app. Alternative: Ctrl+Shift+M, rejected as clashing with browser device mode.
- Notes are ordered by insertion, not by document, so the prompt reads in the order the reader thought of them.
- The tray starts expanded and its collapse state is not stored.
- `folder` reaches `Doc` as a prop from `Shell` (one line) instead of `NoteForAgent` fetching `/api/tree` a second time.
- A selection is accepted when its start is inside the article (a triple click ends at the start of the next block, which can be outside); the design said both ends.
- pre-answered G1: folder name from `/api/tree` is the key; pre-answered G7: built to Doc.NoteForAgent variant A.

## Measured values

- `pnpm run ci`: 244 Vitest tests (35 files) plus the Playwright suite green; the one first-run failure was `e2e/tab-reuse.spec.ts` (flaky, passed on retry).

## Verification

None for the user after archive.

## Evidence

- e2e/screenshots/copy-for-agent.png: tray with two notes (overview.md#limits, guide/setup.md#install), Clear and Copy prompt; matches Doc.NoteForAgent
- e2e/screenshots/copy-for-agent-popover.png: popover on the selection with the path#heading header, quote, textarea, Cancel and Add note; matches Doc.NoteForAgent

## For CLAUDE.md

Notes for the agent: pure logic in `src/ui/notes.ts` (session storage `carrel-notes:<folder>`, prompt builder), UI in `src/ui/NoteForAgent.tsx`, mounted by `Doc.tsx` with the `folder` prop from `Shell.tsx`; Alt+N opens the popover on a keyboard selection.

## R-017 mapping

- Selecting text offers "Note for agent": requirements "Note for agent on a selection" and "A note's content".
- Copy prompt lists path#heading, quote, note: requirements "Copy prompt" and "Tray".
- Reload, Clear, per folder: requirements "Tray" and "Notes live per folder in session storage".
- Nothing written, GET only, sanitizer unchanged: requirement "Read-only".

## Cost

- forecast: S · sonnet · visible · $1.92 · 7.5M tok (priors)
- actual: $0.92 · 2.7M tok · wave · sonnet×2 · workers 2 · reviewers 1 · calls 39 · end ctx 88k
- variance: -52 % (under)
- category: estimate
- reason: The prior for a size S change was $1.92; the change needed two workers, one review and no gates, so the estimate was too high.
