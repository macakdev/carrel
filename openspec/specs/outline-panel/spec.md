# outline-panel Specification

## Purpose

TBD - created by archiving change outline-panel. Update Purpose after archive.

## Requirements

### Requirement: Outline extraction

`src/core/render.ts` SHALL export `outlineOf(src)` that returns the headings of levels 1 to 4 of a Markdown document, in document order, as `{ level, text, id }`. `text` is the plain heading text and `id` equals the `id` that `renderMarkdown` writes on the same heading (duplicates get the same `-1`, `-2` suffixes). Frontmatter is excluded, headings of level 5 and 6 and headings inside code fences are not returned. `GET /api/doc` SHALL return the list as `outline` next to `path` and `html`.

#### Scenario: Levels and ids
- **WHEN** a document holds `# A`, `## B`, `##### Deep`, `## B`
- **THEN** `outlineOf` returns `A` (1, `a`), `B` (2, `b`), `B` (2, `b-1`) and no entry for `Deep`

#### Scenario: Ids match the render
- **WHEN** the same document is rendered
- **THEN** every `id` of the outline is the `id` of one `h1`-`h4` element in the HTML

#### Scenario: No headings
- **WHEN** a document has no headings
- **THEN** `outlineOf` returns an empty list

### Requirement: Outline panel

The right zone of the shell SHALL show the outline of the open document as a nested list of links, nested by heading level, labelled "On this page". Each entry is an `a` whose `href` is the document route with the heading's hash. A plain primary click SHALL scroll the heading into view without a page reload and push a history entry holding path and hash; a click with a modifier key keeps the browser default.

#### Scenario: Click scrolls
- **WHEN** the reader clicks the entry `Deep section` of a long document
- **THEN** the heading `Deep section` is in the viewport and the URL ends with `#deep-section`

#### Scenario: Nesting
- **WHEN** a document has an h2 followed by two h3
- **THEN** the two h3 entries are in a list nested inside the h2 entry

### Requirement: Current heading highlight

While the reader scrolls, the entry of the last heading whose top is at or above the top reading line (a fixed offset below the top of the viewport) SHALL carry `aria-current="location"` and a visible highlight that does not rely on colour alone (heavier weight). Only one entry is current. Before the first heading is reached, the first entry is current. A click on an entry makes its heading current.

#### Scenario: Scrolling moves the highlight
- **WHEN** the reader scrolls from the top of a long document to a later h2
- **THEN** the entry of that h2 has `aria-current="location"` and the entry of the first heading does not

### Requirement: No outline without headings

A document without any h1-h4 heading SHALL render no outline: no "On this page" label and no list. An empty document change (loading, missing or empty folder) shows no outline either.

#### Scenario: Document without headings
- **WHEN** the open document has only paragraphs
- **THEN** the page has no element with the accessible name "On this page"
