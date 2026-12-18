# file-tree Specification

## Purpose

TBD - created by archiving change file-tree. Update Purpose after archive.

## Requirements

### Requirement: Tree API

`GET /api/<folder>/tree` SHALL return JSON `{ "name": <the folder's name>, "paths": [<root-relative Markdown paths>] }` in tree order: within a folder subfolders first, then files, each sorted by name; `.md` and `.markdown` only; dot directories, `node_modules` and `.git` skipped; symbolic links not followed. A folder without Markdown SHALL answer `paths: []`. The route SHALL NOT write into the served folder.

#### Scenario: Folders first
- **WHEN** a folder holds `b.md`, `a/z.md` and `a.markdown`
- **THEN** `/api/<folder>/tree` lists `a/z.md`, `a.markdown`, `b.md`

#### Scenario: Skipped folders
- **WHEN** a folder also holds `.git/x.md`, `node_modules/y.md` and `.hidden/z.md`
- **THEN** none of them is listed

### Requirement: File tree in the left panel

The page SHALL show the folder's Markdown files as a tree in a left `nav` landmark labelled with the folder name, using the ARIA tree pattern: folders are `treeitem`s with `aria-expanded`, files are `treeitem`s linking to their path, the open document has `aria-current="page"`. Folders on the path of the open document SHALL be expanded, others collapsed. The tree SHALL be operable by keyboard with one item in the tab order.

#### Scenario: Tree shown
- **WHEN** the page loads for a folder with `README.md` and `docs/a.md`
- **THEN** a tree with the items `docs` (collapsed) and `README.md` is visible and `README.md` is current

#### Scenario: Keyboard
- **WHEN** focus is on the collapsed folder `docs` and ArrowRight is pressed
- **THEN** `docs` is expanded and `aria-expanded` is `true`

#### Scenario: Keyboard keys
- **WHEN** the tree has focus
- **THEN** ArrowDown and ArrowUp move between visible items, ArrowLeft collapses a folder or moves to its parent, Home and End go to the first and last item, and Enter opens a file or toggles a folder

### Requirement: Reader shell

The page SHALL have three zones as in the board Reader.Main: a header naming Carrel and the folder, the tree in the left panel, the document in the middle `main`, and an empty `aside` labelled "On this page" for the outline of a later change. The shell SHALL use the light or dark theme chosen with the header toggle (light by default, the system scheme ignored, see `theme-toggle`), use `rem` units, show a visible focus ring, and add no edit, save or new-file affordance.

#### Scenario: Three zones
- **WHEN** a document is open
- **THEN** the page has a `nav` with the tree, a `main` with the document and an `aside` named "On this page" that holds no outline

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

### Requirement: In-memory document and link index

`src/core/doc-index.ts` SHALL read the scanned documents with bounded concurrency, parse each with markdown-it `parse()` (no render) and return per document its title, headings, internal link targets and ID mentions, plus the link index: outgoing targets, incoming sources and documents per ID. A link whose target is not a scanned document SHALL be counted as broken. Everything SHALL stay in memory and nothing SHALL be written to the served folder.

#### Scenario: Link index
- **WHEN** `a.md` links to `b.md#x` and to `../out.md`, and `b.md` mentions `R-003`
- **THEN** the outgoing targets of `a.md` are `b.md`, the incoming sources of `b.md` are `a.md`, the link to `../out.md` is ignored and `R-003` maps to `b.md`

#### Scenario: Title
- **WHEN** a document has no H1
- **THEN** its title is the file name without extension

#### Scenario: Broken link
- **WHEN** `a.md` links to `missing.md`
- **THEN** the index counts one broken link and `missing.md` is in no map

### Requirement: Start path on 10,000 files

On a generated 10,000-file folder (`scripts/gen-fixture.mjs`) scan + parse + link index SHALL complete in under 2 s as the median of 5 runs, and from process spawn to the first document's text visible in a Playwright page SHALL take under 2 s as the median of 5 runs. `pnpm run ci` SHALL run both measurements, and the served fixture SHALL be byte-identical (hashes and mtimes) after the e2e run. The tree and the first document SHALL NOT wait for the link index.

#### Scenario: 10,000-file index
- **WHEN** the timing test runs scan, parse and link index five times on the generated folder
- **THEN** the median is below 2000 ms and the index has 10,000 documents

#### Scenario: 10,000-file first document
- **WHEN** the e2e starts the built CLI five times for the generated folder and measures spawn to the first document's text visible
- **THEN** the median is below 2000 ms and the folder is unchanged
