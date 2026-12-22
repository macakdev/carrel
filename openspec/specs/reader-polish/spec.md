# reader-polish Specification

## Purpose

TBD - created by archiving change reader-polish. Update Purpose after archive.

## Requirements

### Requirement: Doc metadata in the doc API

`GET /api/doc` for a document SHALL also return `title` (the first H1, else the file name without extension), `mtime` (modification time in milliseconds), `words` (the number of whitespace-separated tokens of the body that hold a letter or digit, frontmatter excluded) and `linksOut` (the number of distinct documents the file links to). The `linked=only` response SHALL NOT change.

#### Scenario: Meta fields
- **WHEN** `README.md` holds a frontmatter block, `# Hello` and the paragraph `See [a](a.md) and [b](a.md) now.`
- **THEN** the response has `title` "Hello", a numeric `mtime`, `words` 6 and `linksOut` 1

### Requirement: Folder button in the header

The header SHALL show a button named "Folder: <name>" after the brand, showing only the folder's display name, or the folder's own name when it has none. It SHALL open the folder dropdown (`several-folders`), also when one folder is served.

#### Scenario: One folder
- **WHEN** the reader is open on a folder named `sample-product`
- **THEN** the header has an enabled button "Folder: sample-product" showing `sample-product`

### Requirement: Tree icons and the changed-dot slot

Every tree row SHALL show an icon: a folder icon for folders and a file icon for files, both `aria-hidden`. Every file row SHALL end with an empty slot for the changed dot (`.changed-slot`, `aria-hidden`); it holds no content and no behaviour in this change. The tree keeps its ARIA tree pattern and keyboard behaviour.

#### Scenario: Icons
- **WHEN** the tree shows a folder and a file
- **THEN** each row holds one `svg` icon and the file row holds an empty `.changed-slot`

### Requirement: Path, age and words above the title

The document SHALL be preceded by one line with its path (folders separated by " / "), its age ("updated just now", "updated N min ago", "N h ago", "N days ago", from `mtime`) and its word count ("1,840 words"). The first heading of the document SHALL have no space above it beyond that line's own spacing.

#### Scenario: Meta line
- **WHEN** `docs/guide.md` is open
- **THEN** a line above the title shows `docs / guide.md`, "updated … ago" and "N words", and the H1 starts within 24 px below that line

### Requirement: Link counts in the outline

The outline SHALL end with "Linked from N" (a control that scrolls to the Linked from section; shown once the list has loaded) and "Links out N". They appear with the outline, so a document without headings shows neither.

#### Scenario: Counts
- **WHEN** a document with headings is linked from two documents and links to three others
- **THEN** the outline shows "Linked from 2" and "Links out 3"

### Requirement: Mermaid in the palette

Mermaid SHALL be initialised with its `base` theme and theme variables taken from the palette's CSS variables of the active `data-theme` (text, background, borders, link colour), so diagrams use the reader's colours in light and dark and are redrawn when the theme changes. The invalid-diagram behaviour does not change.

#### Scenario: Both themes
- **WHEN** a document with a diagram is shown in light and then in dark
- **THEN** a node's fill and stroke equal the palette's surface and text colours of that theme, not Mermaid's default purple

### Requirement: Tab title

The tab title SHALL be "<doc title> · <folder name>" with the title from the doc API, and the folder name alone when no document is open (empty folder, missing or deleted document). The folder name SHALL be the display name when the folder has one. The title SHALL change on navigation, when the document's title changes and when the folder is renamed.

#### Scenario: Navigation
- **WHEN** the reader opens `README.md` titled "Hello" in folder `basic` and then another document titled "Other"
- **THEN** the tab title is "Hello · basic" and then "Other · basic"

#### Scenario: Renamed folder
- **WHEN** the folder `basic` is renamed to "Basics" while "Hello" is open
- **THEN** the tab title is "Hello · Basics"

### Requirement: Two widths

At 1280 px the page SHALL show three zones (tree, document, outline) with the folder button in the header. At 799 px the tree and the outline SHALL stay behind their header buttons and open as overlays (`narrow-layout`); the meta line and the folder button stay visible.

#### Scenario: Narrow
- **WHEN** the window is 799 px wide
- **THEN** the tree and outline are hidden behind buttons, the outline opens as an overlay and shows the counts, and the meta line is above the title
