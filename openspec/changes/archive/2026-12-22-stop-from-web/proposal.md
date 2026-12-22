# Proposal: stop-from-web

## Why

One server holds every folder, and it lives in whichever terminal started it first. With many projects open, a folder that is no longer needed cannot be taken out, and stopping Carrel means finding that terminal (R-022, IN-064).

## What Changes

- Every row of the folder dropdown gets a remove control. The folder leaves the server in every tab; its files stay.
- "Stop Carrel" at the end of the dropdown ends the process after one confirmation. Pages then say Carrel was stopped and how to start it again.
- Two POST routes, accepted only from a page of the same server. Every other route stays GET only.

**Out of scope:** adding a folder from the browser, a background or autostart mode, a saved list of folders, stopping servers of another state directory.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `several-folders`: removing a folder and stopping the server from the dropdown.
- `read-only-security`: two guarded POST routes beside GET.

## Impact

R-022, AD-38 (narrows AD-03 and AD-37; AD-30 and AD-36 stay). Board: Reader.Folders, extended in its own style without a new board (the owner's go-ahead, 2026-12-22). Code: `src/server/actions.ts` (new), `app.ts`, `roots.ts`, `routes/`, `src/cli/main.ts`, `src/ui/Folders.tsx`, `Shell.tsx`, `live.ts`, `router.ts`, `folder-list.ts`, `shell.css`. No dependency.
