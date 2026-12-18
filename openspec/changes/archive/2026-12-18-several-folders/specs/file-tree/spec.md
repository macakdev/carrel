# Spec Delta

## MODIFIED Requirements

### Requirement: Tree API

`GET /api/<folder>/tree` SHALL return JSON `{ "name": <the folder's name>, "paths": [<root-relative Markdown paths>] }` in tree order: within a folder subfolders first, then files, each sorted by name; `.md` and `.markdown` only; dot directories, `node_modules` and `.git` skipped; symbolic links not followed. A folder without Markdown SHALL answer `paths: []`. The route SHALL NOT write into the served folder.

#### Scenario: Folders first
- **WHEN** a folder holds `b.md`, `a/z.md` and `a.markdown`
- **THEN** `/api/<folder>/tree` lists `a/z.md`, `a.markdown`, `b.md`

#### Scenario: Skipped folders
- **WHEN** a folder also holds `.git/x.md`, `node_modules/y.md` and `.hidden/z.md`
- **THEN** none of them is listed

### Requirement: URL follows the open document

The URL path SHALL be the folder id and the root-relative path of the open document (`/docs/guide/a.md`, folder `docs`). Selecting a file in the tree SHALL push a history entry without a full page reload, and Back and Forward SHALL show the document of the entry. A folder URL (`/docs/`) SHALL open the folder's first document and replace the URL with its path; `/` and a URL without a folder id SHALL redirect to the first folder.

#### Scenario: Open and Back
- **WHEN** the first document is open and the user selects `guide/a.md` in the tree and then presses Back
- **THEN** the URL is `/<folder>/guide/a.md` after the selection, the first document is shown again after Back and the URL is its path

#### Scenario: Reload
- **WHEN** the page is reloaded at `/<folder>/guide/a.md`
- **THEN** `guide/a.md` is shown and the folder `guide` is expanded in the tree

#### Scenario: Folder URL
- **WHEN** the page loads at `/<folder>/` for a folder with `README.md`
- **THEN** `README.md` is shown, the URL is `/<folder>/README.md` and Back does not return to `/<folder>/`

#### Scenario: Root URL
- **WHEN** the page loads at `/`
- **THEN** the browser lands under the first folder's id

#### Scenario: Unknown path
- **WHEN** the URL is `/<folder>/nope.md`
- **THEN** the page shows a sentence naming `nope.md`, saying it was not found and to choose a file from the tree, and the tree stays usable
