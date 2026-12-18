# Tasks

Per-task check: `pnpm run check` (ship.ci_task) plus the command named in the task. Full `pnpm run ci` once after the last task. Line ranges are hints.

## 1. Notes core

- [x] 1.1 Create `src/ui/notes.ts`: `Note`, `loadNotes`, `saveNotes`, `nearestHeadingId`, `refOf`, `buildPrompt` (design decisions 1, 2, 8). Create `test/notes.test.ts` (prompt format with and without heading, multi-line quote, storage round trip and key per folder, nearest heading with jsdom-free fake or happy-dom already used by the tests; if no DOM environment exists, take the heading list as plain `{ id, before }` input). Check: `pnpm run check`, then `pnpm exec vitest run test/notes.test.ts` in a slot.

## 2. UI

- [x] 2.1 Create `src/ui/NoteForAgent.tsx`: selection button, popover, Alt+N, ⌘↵, Escape, tray with collapse, Copy prompt (`copyText` from `src/ui/copy.ts`), Clear (decisions 3 to 7). Props: `path`, `folder`, `article: RefObject<HTMLElement>`.
- [x] 2.2 `src/ui/Doc.tsx` (return block, about 260-272): add `folder?: string` to the props (about 63-78) and mount `<NoteForAgent … />` after `<LinkedFrom>`; `src/ui/Shell.tsx` (the `<Doc` element, about 229): pass `folder={tree?.name}`. Check: `pnpm run check`.
- [x] 2.3 Styles in `src/ui/doc.css` (popover, selection button) and `src/ui/shell.css` (tray) with the existing variables, both themes, narrow width; no new off-token colour. Check: `pnpm run check` (includes `test/theme.test.ts`).

## 3. End to end

- [x] 3.1 Create `e2e/copy-for-agent.spec.ts` (pattern of `e2e/render-parity.spec.ts`, serve a fixture copy of `e2e/fixtures/reader` or a new `e2e/fixtures/notes` folder; fixtures are read-only at e2e time, so a new fixture is committed): selection by mouse shows the action; Alt+N after keyboard selection; two notes in two docs copy as one prompt (clipboard permissions granted on the context); reload keeps them; Clear removes them; a second server on another folder shows none; request listener sees only GET; `snapshot` before and after equal. Screenshot `e2e/screenshots/copy-for-agent.png` with the popover and the tray as in the board. Check: scoped `pnpm exec playwright test e2e/copy-for-agent.spec.ts` in a slot, then `pnpm run ci`.
