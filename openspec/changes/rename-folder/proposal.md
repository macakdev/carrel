# Proposal: rename-folder

## Why

The switcher shows each folder by its name on disk. With many projects open, names such as `development` or `docs` say little, so finding the right one means reading paths (R-023, IN-065).

## What Changes

- Every row of the folder dropdown gets a rename control. The name turns into a field: Enter saves, Escape cancels, an empty name brings the folder's own name back.
- The display name is used in the dropdown (with its initials), the header button, the search field's label and the tab title. The path stays visible under it.
- The name is kept in the browser per folder (by its real path), so it survives a reload and a restart of the server.
- The dropdown also opens with one folder, so a single folder can be renamed too.

**Out of scope:** renaming the folder on disk, changing URLs, a name given on the command line, names shared between browsers or ports, custom colours or icons.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `several-folders`: display names; the folder list carries the root id; the dropdown opens with one folder and its rows hold controls.
- `reader-polish`: the header button and the tab title show the display name.

## Impact

R-023, AD-39 (AD-05 stays; AD-36 changes in one point: the dropdown opens with one folder too, decided by the owner on 2026-12-22). Board: Reader.Folders, extended in its own style without a new board (the owner's go-ahead, 2026-12-22). Code: `src/ui/Folders.tsx`, `src/ui/folder-list.ts`, a new `src/ui/folder-names.ts`, `src/ui/Shell.tsx`, `src/ui/shell.css`, `src/server/routes/folders.ts`. No dependency, no write on the server.
