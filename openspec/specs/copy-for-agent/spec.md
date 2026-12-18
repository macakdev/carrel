# copy-for-agent Specification

## Purpose

TBD - created by archiving change copy-for-agent. Update Purpose after archive.

## Requirements

### Requirement: Note for agent on a selection

When the reader selects text inside the document article, the UI SHALL offer "Note for agent" next to the selection. Choosing it SHALL open a popover with a textarea, Cancel and "Add note" (⌘↵ or Ctrl+Enter adds). With text selected by keyboard, the shortcut Alt+N SHALL open the same popover. The popover SHALL close on Cancel or Escape and keep nothing.

#### Scenario: Selecting text offers the action
- **WHEN** the reader selects a passage of the open document with the mouse
- **THEN** a "Note for agent" button is visible

#### Scenario: Keyboard
- **WHEN** the reader selects text with Shift+arrows and presses Alt+N
- **THEN** the popover opens with the textarea focused

#### Scenario: Cancel
- **WHEN** the popover is open and the reader presses Cancel
- **THEN** the popover closes and no note is added

### Requirement: A note's content

A note SHALL hold the document path, the id of the nearest h1 to h4 heading above the start of the selection (the ids the renderer wrote; none above means the path alone), the selected text and the reader's note. A note with an empty text SHALL NOT be added.

#### Scenario: Nearest heading
- **WHEN** a passage under `## Scope` is selected and noted
- **THEN** the note's reference is `<path>#scope`

#### Scenario: No heading above
- **WHEN** a passage before the first heading is selected and noted
- **THEN** the note's reference is the path alone

### Requirement: Tray

A floating tray at the bottom right SHALL list the notes of the current folder, each with its `path#heading`, the quoted text and the note, and SHALL offer "Copy prompt" and "Clear". The tray SHALL be absent while the folder has no notes. It SHALL be collapsible, and its buttons SHALL be reachable by Tab.

#### Scenario: Tray appears
- **WHEN** a note is added
- **THEN** the tray shows it with a count of 1

#### Scenario: Clear
- **WHEN** the reader presses Clear
- **THEN** the tray disappears and the folder's stored notes are removed

### Requirement: Copy prompt

"Copy prompt" SHALL put one Markdown prompt on the clipboard through `navigator.clipboard`: per note a line with `path#heading` (or the path alone), the selected text as a blockquote and the note, in the order the notes were added.

#### Scenario: Two notes in two docs
- **WHEN** one note is added in each of two documents and Copy prompt is pressed
- **THEN** the clipboard holds one prompt naming both `path#heading` references, both quotes as blockquotes and both notes

### Requirement: Notes live per folder in session storage

Notes SHALL be kept in `sessionStorage` under a key made from the folder name from `/api/tree`. They SHALL survive a reload, SHALL NOT appear in another folder's view and SHALL NOT be kept in any other storage.

#### Scenario: Reload
- **WHEN** a note is added and the page is reloaded
- **THEN** the tray still shows the note

#### Scenario: Another folder
- **WHEN** notes exist for folder `a` and the app is served for folder `b` in the same tab session
- **THEN** the tray shows none of them

### Requirement: Read-only

Adding, listing, copying and clearing notes SHALL NOT write into the folder and SHALL NOT make any request other than GET. The sanitizer allowlist SHALL be unchanged.

#### Scenario: Only GET
- **WHEN** the reader adds notes, copies the prompt and clears
- **THEN** a request listener saw no request with a method other than GET, and `e2e/global.ts` finds the fixture unchanged
