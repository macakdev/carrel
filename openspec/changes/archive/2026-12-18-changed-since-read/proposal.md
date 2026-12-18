## Why

An agent rewrites docs between two reads, and the reader cannot tell which ones changed or what changed in them (R-019, BA-04, IN-047). The owner accepted a browser-side answer (AD-29): the browser remembers, per served folder, the time and text of each doc it opened, so the tree can mark changed docs and the open doc can show which blocks differ. No git and no server-side history, so the server stays read-only and in memory (AD-03, AD-05).

## What Changes

- **Tree API (AD-29).** `GET /api/<folder>/tree` also returns `rootId` (a hash of the folder's real path, stable across restarts and ports) and `mtimes`, one modification time (ms) per entry of `paths`. Existing consumers ignore the extra fields.
- **Browser store (AD-29).** `src/ui/changed-store.ts` keeps, per root id and doc path, the last-seen modification time, the time it was seen and the rendered block texts, in IndexedDB, with no size cap. The store logic sits behind a small key-value interface so Vitest runs it on a memory backend.
- **Tree marks (AD-35).** A doc whose tree modification time is newer than the stored one gets a dot with the accessible label "changed since you last read it", until it is opened. A doc never opened, or any doc with an empty store, is not marked. Live-reload batches refetch the tree, so marks follow edits without a reload.
- **Opened changed doc (AD-35).** A summary bar (counts of added, changed and removed blocks, how long ago it was read, "Next change", "Mark as read") and tinted blocks: added blue, changed amber with the earlier text behind "Before", removed as one struck-through line. The block diff is own code in `src/ui/block-diff.ts`.
- **Folder dropdown.** Each folder in the `several-folders` dropdown shows its count of changed docs.

## Out of scope

- Git integration, word-level diff, server-side history, a "recently changed" page, a storage cap.

## Capabilities

### New Capabilities

- `changed-since-read`: tree fields, the browser store keyed by root id, tree marks, the summary bar and block tints, the dropdown count.

### Modified Capabilities

None.

## Impact

- Requirement R-019; decisions AD-29, AD-35 (AD-05, AD-03 kept); board Reader.Changed.
- Code: `src/server/roots.ts` (`rootIdOf`), `src/server/routes/tree.ts`, `src/ui/` (new `changed-store.ts`, `block-diff.ts`, `changed.ts`, `ChangedBar.tsx`; `Shell.tsx`, `Tree.tsx`, `Doc.tsx`, `Folders.tsx`, `folder-list.ts`, `shell.css`, `doc.css`).
- No new dependency (G2 pre-answer): IndexedDB is a browser API, the diff is own code.
