# doc-search Specification

## Purpose

TBD - created by archiving change doc-search. Update Purpose after archive.

## Requirements

### Requirement: Search index in memory

The server SHALL keep a full-text index of the Markdown documents of the served folder in memory only, over file name, title, headings and text. It SHALL be built in the background in chunks that yield to the event loop, so the first document and the tree are not delayed by it, and SHALL send nothing over the network and write nothing to disk. When the watcher reports changed, added or removed documents, only those documents SHALL be re-indexed.

#### Scenario: Index follows a change
- **WHEN** a served document gains a new word and the watcher reports the change
- **THEN** a query for that word returns the document and a query for a removed word no longer does

#### Scenario: Removed document
- **WHEN** a served document is deleted
- **THEN** it no longer appears in any result

### Requirement: Search route

`GET /api/search?q=<text>` SHALL return `{ results, docs, ms }`. Each result SHALL have `path`, `title`, `kind` (`file`, `heading` or `text`), `heading` (text, or empty), `anchor` (heading id, or empty) and `context` (a line of text around the match). Terms SHALL match by prefix and all terms SHALL be required. An empty query SHALL return no results. The route SHALL answer only GET and only for loopback hosts, like every route.

#### Scenario: Match in text
- **WHEN** a document has the word "offline" under the heading "Sync" and the query is `offline`
- **THEN** the result has `kind: "text"`, `anchor: "sync"` and a `context` containing "offline"

#### Scenario: Match in a heading
- **WHEN** the query matches a heading text
- **THEN** the result has `kind: "heading"`, that heading and its anchor

#### Scenario: Match in a file name
- **WHEN** the query matches a file name and no heading or text of that document
- **THEN** the result has `kind: "file"` and an empty anchor

#### Scenario: Foreign host
- **WHEN** the route is requested with a non-loopback Host header
- **THEN** the answer is 403

### Requirement: Query time on the large fixture

On the 10,000-file fixture a query SHALL be answered in under 300 ms (median of 5 runs, measured by a test), and the first document SHALL stay visible in under 2 s with the index building in the background.

#### Scenario: 10,000 files
- **WHEN** five queries run against the built index of the 10,000-file fixture
- **THEN** the median answer time is under 300 ms

### Requirement: Search palette

⌘K (Ctrl+K on other systems) and the header search field SHALL open a modal palette with a labelled search input focused. Typing SHALL show results grouped as Files, Headings and In text, each with the document path and a context line, with the matched words marked.

#### Scenario: Results shown
- **WHEN** the reader opens the palette and types a word found in a heading and in text
- **THEN** the results list a Headings group and an In text group, each entry with its path and context line

#### Scenario: No match
- **WHEN** the query matches nothing
- **THEN** the palette says `No results for “<query>”`

### Requirement: Palette keyboard

ArrowDown and ArrowUp SHALL move the active result (exposed with `aria-activedescendant`), Enter or a click SHALL open the document at the result's heading and close the palette, ⌘/Ctrl+Enter SHALL open it in a new tab, and Escape SHALL close the palette and return the focus to the element that had it. The palette SHALL be usable with the keyboard alone.

#### Scenario: Keyboard only
- **WHEN** the reader presses Ctrl+K, types a word, presses ArrowDown and Enter
- **THEN** the palette closes and the URL is the result's path with the heading as fragment, scrolled to that heading

#### Scenario: Escape returns focus
- **WHEN** the palette was opened from the header field and the reader presses Escape
- **THEN** the palette is gone and the header field has the focus

### Requirement: Header search field

The header SHALL follow the board Reader.Main: brand and folder at the left, a search field in the middle showing "Search in <folder>/" and the ⌘K hint, and the Live indicator and the theme toggle grouped at the right. The search field SHALL be a button that opens the palette, reachable by keyboard, and SHALL stay reachable in the narrow layout.

#### Scenario: Header order
- **WHEN** the page is wide
- **THEN** the search field lies between the brand and the Live indicator, and the Live indicator lies directly before the theme toggle

#### Scenario: Narrow window
- **WHEN** the window is narrower than 800 px
- **THEN** the search field (or its icon) is visible and opens the palette
