# Design: rename-folder

## Context

See proposal.md (Why). `src/ui/Folders.tsx` draws the dropdown as a listbox whose keys live on the header button; with one folder the button is disabled. `/api/folders` gives id, name and path; `/api/<folder>/tree` already gives `rootId`. Browser-side state exists for the theme (`theme.ts`), notes (`notes.ts`) and history (`changed-store.ts`).

## Goals / Non-Goals

**Goals:** the R-023 criteria by mouse and keyboard; no server state.
**Non-Goals:** anything on disk, in the URL or on the command line.

## Decisions

1. **Name store** (`src/ui/folder-names.ts`): one local storage key per folder, `carrel-folder-name:<rootId>`, so two tabs never overwrite each other's names. `useFolderNames()` re-renders on a rename in this tab and, through the `storage` event, in others. Alternative: one JSON map; rejected (lost updates between tabs).
2. **`/api/folders` returns `rootId`** (`rootIdOf(root.path)`), so rows of folders nobody opened can be named too.
3. **Rows hold controls, so the dropdown is no longer a listbox.** An option may not contain buttons. The popover becomes a labelled dialog with one row per folder: a choose button (`aria-current` on the current one) and a rename button. Arrow keys, Enter and Escape on the header button work as before; Tab now moves into the rows, and the popover closes when the focus leaves it.
4. **Rename in place:** the row's text is replaced by an input of the same size with the path under it. Leaving the field saves, as in Finder; Escape cancels and does not close the dropdown.

## Risks / Trade-offs

- [Names are per browser and per port] -> accepted in AD-39; Carrel uses port 4747 unless it is busy.
- [Local storage unavailable] -> the name lasts until the page is closed.

## Agent decisions

- The search field's label uses the display name too, because it sits beside the folder button; the tree keeps the name on disk. Alternative: the name on disk in the label; rejected (two names side by side).
- The rename control is always visible, muted, not only on hover, so it works by touch and is found the first time.
- Names are cut at 60 characters in the field, so the header stays usable.
- pre-answered G7: no separate board; the dropdown of Reader.Folders is extended in its own style.

## Measured values

None: no performance target in this change.

## Verification

Nothing the owner verifies after archive.

## Requirement mapping

| Criterion (R-023) | Requirement |
| --- | --- |
| Rename per folder, Enter saves, Esc cancels | Folder display names (Rename and save, Cancel, Keyboard only) |
| Dropdown, header button, tab title, initials, path | Folder display names; Folder button in the header; Tab title |
| Survives reload and restart, by root id | Folder display names (Reload and restart, Two folders with the same name); Folder list |
| Empty name resets | Folder display names (Reset) |
| URLs, folder and files unchanged | Folder display names (Rename and save) |
