# changed-since-read Specification

## Purpose

TBD - created by archiving change changed-since-read. Update Purpose after archive.

## Requirements

### Requirement: Tree carries root id and modification times

`GET /api/<folder>/tree` SHALL also return `rootId` (a string derived from the folder's real path only, so it is the same after a restart and different for another folder on the same port) and `mtimes` (one modification time in ms per entry of `paths`, in the same order). The route SHALL stay GET-only and SHALL NOT write into the served folder.

#### Scenario: Root id and times
- **WHEN** `/api/<folder>/tree` is requested for a folder with two Markdown files
- **THEN** the answer holds `rootId` and `mtimes` with two numbers, each equal to the file's modification time

#### Scenario: Two folders, two root ids
- **WHEN** two different folders are served one after the other on the same port
- **THEN** their `rootId` values differ, and serving the first folder again gives its first `rootId`

### Requirement: Browser keeps what was last read

The browser SHALL keep, in IndexedDB and per root id, for each doc it opened: the modification time, the time it was seen and the text of its rendered blocks. The history SHALL live only in the browser and have no size cap. Histories of different root ids SHALL never mix.

#### Scenario: Two roots, separate histories
- **WHEN** a doc `a.md` is stored under root id `r1` and the store is read for root id `r2`
- **THEN** `r2` has no entry for `a.md`, and `r1` still has its own

#### Scenario: Stored on open
- **WHEN** a doc is opened and shown
- **THEN** the store holds its modification time and block texts under the folder's root id

### Requirement: Changed docs are marked in the tree

A doc that was opened before in this browser and whose modification time is newer than the stored one SHALL be marked in the tree with a dot and the accessible label "changed since you last read it", until it is opened again. A doc never opened in this browser SHALL NOT be marked, and with an empty store nothing SHALL be marked. A change batch from live reload SHALL refetch the tree and update the marks without a page reload.

#### Scenario: Edited behind the reader's back
- **WHEN** the reader opened `a.md`, opened `b.md`, and `a.md` is then edited on disk
- **THEN** the tree marks `a.md` without a reload, and does not mark `b.md`

#### Scenario: Marked until opened
- **WHEN** the reader opens the marked `a.md`
- **THEN** the mark is gone from the tree

#### Scenario: First visit
- **WHEN** a folder is opened in a browser with an empty store
- **THEN** no doc is marked

### Requirement: Opening a changed doc shows the blocks that differ

Opening a doc that changed since it was last seen SHALL show a summary bar (counts of added, changed and removed blocks, "Next change", "Mark as read") and tint the top-level blocks of the rendered doc: new text added, text that differs at the same position changed (the earlier text behind "Before"), a deleted block one struck-through line. A doc with no differing block SHALL show no bar.

#### Scenario: Added, changed and removed
- **WHEN** a doc is opened after one block was added, one edited and one deleted
- **THEN** the bar reads "1 added", "1 changed" and "1 removed", the blocks carry their tints, and the edited block's earlier text is behind "Before"

#### Scenario: Next change
- **WHEN** the reader presses "Next change"
- **THEN** the page scrolls to the next tinted block after the one reached last, and wraps after the last

#### Scenario: Mark as read
- **WHEN** the reader presses "Mark as read"
- **THEN** the bar and the tints disappear

#### Scenario: Block diff
- **WHEN** the old blocks are `A, B, C` and the new blocks are `A, B2, C, D`
- **THEN** the diff reports `B2` as changed (earlier `B`), `D` as added, and nothing removed

### Requirement: Folder dropdown shows changed counts

Each folder in the several-folders dropdown SHALL show the number of its docs marked as changed, and nothing when the number is 0.

#### Scenario: Count per folder
- **WHEN** one marked doc exists in the second folder and none in the first
- **THEN** the dropdown shows 1 beside the second folder and nothing beside the first
