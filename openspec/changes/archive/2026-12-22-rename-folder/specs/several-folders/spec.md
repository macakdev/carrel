## ADDED Requirements

### Requirement: Folder display names

Each row of the folder dropdown SHALL offer renaming, which turns the name into a text field holding the current name. Enter or leaving the field SHALL save; Escape SHALL cancel and keep the dropdown open. The saved name SHALL be shown in the dropdown with initials made from it, on the header's folder button and in the tab title; the folder's path SHALL stay visible in its row.

#### Scenario: Rename and save
- **WHEN** the user activates rename on the folder `development`, types "Product line" and presses Enter
- **THEN** the row, the header button and the tab title show "Product line", the initials are "PL", the path is unchanged and the URL still begins with `/development/`

#### Scenario: Cancel
- **WHEN** the user types a new name and presses Escape
- **THEN** the old name is shown and the dropdown stays open

#### Scenario: Keyboard only
- **WHEN** the dropdown is open and the user tabs to a rename control and presses Enter
- **THEN** the field has the focus, and after saving the focus is back on that control

### Requirement: Display names stay in the browser

A display name SHALL be kept in the browser only, keyed by the folder's root id. An empty name, or the folder's own name, SHALL remove it. URLs, the served folder and the server SHALL NOT change.

#### Scenario: Reset
- **WHEN** the user saves an empty name
- **THEN** the folder's own name is shown again

#### Scenario: Reload and restart
- **WHEN** a folder was renamed and the page is reloaded, or the server is restarted on the same port
- **THEN** the display name is still shown

#### Scenario: Two folders with the same name
- **WHEN** `~/x/docs` and `~/y/docs` are served and the first is renamed
- **THEN** the second keeps its name

## MODIFIED Requirements

### Requirement: Folder list

`GET /api/folders` SHALL return `{ "folders": [{ "id", "name", "path", "rootId" }] }` in registration order, where `path` is the real path with the home folder shortened to `~` and `rootId` is the same root id `/api/<folder>/tree` returns.

#### Scenario: List
- **WHEN** two folders are served
- **THEN** `/api/folders` lists both with id, name, shortened path and root id, in the order given

### Requirement: Folder dropdown

The header's folder button SHALL open a dropdown listing every folder with its initials, name and shortened path, the current one marked, and the line "Add a folder by running `carrel ~/path` in a terminal. It opens here, in the same tab." Choosing a folder SHALL open that folder's first document and close the dropdown. The dropdown SHALL open with one folder too. Every control in it SHALL be reachable by Tab, and the dropdown SHALL close when the focus leaves it.

#### Scenario: Switch folder
- **WHEN** two folders are served and the user opens the dropdown and chooses the second
- **THEN** the URL begins with the second folder's id, the tree shows its files and the dropdown closes

#### Scenario: Keyboard
- **WHEN** the button is focused and the user presses Enter, ArrowDown, Enter
- **THEN** the dropdown opens and the second folder is chosen; Escape closes it and returns the focus to the button; a click outside also closes it

#### Scenario: Folder added while open
- **WHEN** `carrel c` joins while the page is open
- **THEN** the dropdown lists `c` without a reload

#### Scenario: One folder
- **WHEN** one folder is served
- **THEN** the folder button opens the dropdown with that one folder
