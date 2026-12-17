# live-reload Specification

## Purpose

Keep the open page in step with the served folder while files change under it: the document, the tree and Linked from update without a reload and without losing the reader's place, and the page says when it has lost the server.

## Requirements

### Requirement: Change stream

The server SHALL expose `GET /api/events` as a Server-Sent Events stream, answered only to loopback hosts like every other route. Within 500 ms after a Markdown file under the served folder is written, created, deleted or renamed it SHALL send a `change` event with the root-relative paths of the files concerned and whether the set of files or folders changed.

#### Scenario: New file
- **WHEN** `new.md` is created in the served folder
- **THEN** a `change` event names `new.md` and says the file set changed

#### Scenario: Foreign host
- **WHEN** the stream is requested with a `Host` header that is not loopback
- **THEN** the answer is 403

### Requirement: Change events are quiet and ordered

Bursts of writes to one file SHALL produce one event. Files and folders the tree ignores SHALL produce none. The server SHALL send an event only after its link index reflects the change.

#### Scenario: Edit produces one event
- **WHEN** `a.md` is written three times within 20 ms
- **THEN** one `change` event names `a.md` and says the file set did not change

#### Scenario: Ignored file
- **WHEN** a file inside `node_modules/` or a hidden folder, or a non-Markdown file, is written
- **THEN** no `change` event is sent

### Requirement: Link index follows the folder

While the server runs with a watcher, the link index used by Linked from and ID references SHALL be updated for the changed files only and SHALL NOT expire by age. The server SHALL NOT write into the served folder.

#### Scenario: Link added
- **WHEN** `a3.md` gains a link to `b.md`
- **THEN** the next `linked=only` answer for `b.md` lists `a3.md`

#### Scenario: Document deleted
- **WHEN** `a3.md` is deleted
- **THEN** `b.md` no longer lists `a3.md` and no other document lists it as a target

### Requirement: Open document updates in place

The page SHALL re-render the open document when its file changes, in under one second from the write, with the scroll position unchanged and without showing a loading state. It SHALL refresh the Linked from section of the open document after any change event.

#### Scenario: Edit while scrolled
- **WHEN** the reader has scrolled down a long document and an agent changes a paragraph above and below the viewport
- **THEN** the page shows the new text within one second and the scroll position is the same as before

#### Scenario: Link added elsewhere
- **WHEN** B is open and `a3.md` gains a link to B
- **THEN** Linked from in B lists A3 without a reload

### Requirement: Tree follows the folder

The page SHALL update the file tree when a change event says the set of files or folders changed, without a reload and keeping expanded folders and the open document.

#### Scenario: File added and removed
- **WHEN** `notes/new.md` is created and then deleted
- **THEN** it appears in the tree under `notes` and later disappears

### Requirement: Disconnected banner and reconnect

When the connection to the server is lost the page SHALL show a visible "disconnected" banner and keep showing the last document. When the server is reachable again the page SHALL reconnect by itself, hide the banner and refresh the document, the tree and Linked from, because changes may have been missed.

#### Scenario: Server stops and returns
- **WHEN** the server is stopped and later started again on the same address
- **THEN** the banner appears while it is down and disappears after it returns, and an edit made while it was down is shown

### Requirement: Deleted open document

When the open document is deleted the page SHALL say that it no longer exists and list the nearest documents: those in its folder, else in the closest parent folder that has any, at most five. If the file comes back the page SHALL show it again.

#### Scenario: Open file deleted
- **WHEN** `docs/a.md` is open and is deleted while `docs/b.md` exists
- **THEN** the page says `docs/a.md` no longer exists and links to `docs/b.md`

#### Scenario: File restored
- **WHEN** the deleted file is created again
- **THEN** the page shows its content
