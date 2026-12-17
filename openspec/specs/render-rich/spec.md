# render-rich Specification

## Purpose

TBD - created by archiving change render-rich. Update Purpose after archive.

## Requirements

### Requirement: Highlighted code blocks

The reader SHALL highlight every fenced code block whose language is in the bundled list with Shiki, in the browser. Highlighting SHALL use CSS variables so that light and dark colors follow `data-theme` without a second pass. A block with an unknown or missing language SHALL stay plain text in a `pre`. The text of a block SHALL NOT change.

#### Scenario: Known language
- **WHEN** the document holds a fence tagged `ts`
- **THEN** the `pre` carries the class `shiki` and its tokens are `span` elements with a color, and the text content equals the source

#### Scenario: Unknown language
- **WHEN** the document holds a fence tagged `nosuchlang`
- **THEN** the block stays a plain `pre` and nothing is thrown

### Requirement: Mermaid diagrams

The reader SHALL draw a fence tagged `mermaid` as an inline SVG in the browser, with Mermaid's strict security level and no network access. Mermaid SHALL be loaded only when the document has such a block. A diagram that fails to parse SHALL keep its source in a `pre` and be followed by an error note (`role="note"`, class `diagram-error`) with the parser message; other blocks in the document SHALL still render.

#### Scenario: Valid diagram
- **WHEN** the document holds a valid `flowchart` in a `mermaid` fence
- **THEN** the block is replaced by a `figure` holding an `svg` with the diagram's nodes

#### Scenario: Invalid diagram
- **WHEN** the document holds an invalid diagram in a `mermaid` fence
- **THEN** the source stays visible in a `pre`, an error note follows it, and the following code block is still highlighted

### Requirement: Light and dark theme

The reader SHALL define color tokens (text, background, muted text, borders, links, code, diagram surfaces) for two themes selected by `data-theme` on `<html>`, light being the default, with text contrast of at least 4.5:1 (AA) in both. `prefers-color-scheme` SHALL NOT be followed (AD-25); the control is the header toggle of `theme-toggle`.

#### Scenario: Dark system theme
- **WHEN** the system prefers dark and the reader has not chosen dark
- **THEN** the document stays light

#### Scenario: Dark theme
- **WHEN** `data-theme` is `dark`
- **THEN** the document background is dark, the body text is light and a highlighted token has a different color than in light

#### Scenario: Contrast
- **WHEN** body text, muted text and links are measured in both themes
- **THEN** each pair is at least 4.5:1

### Requirement: Reading measure and typography

The document column SHALL have a line length of 65 to 80 characters for body text (a `max-width` in `ch`), centered, with a body font size of at least 16px, a line height of at least 1.5, and code in a monospace stack. Wide content (tables, code, diagrams) SHALL scroll or scale inside the column and not widen the page.

#### Scenario: Measure
- **WHEN** a long paragraph is rendered in a 1440 px wide window
- **THEN** the paragraph's width in characters is between 65 and 80

### Requirement: No outside requests

Highlighting and diagrams SHALL work from the bundle served by the carrel server. A page load with a code block and diagrams SHALL make requests only to `127.0.0.1`.

#### Scenario: Hosts
- **WHEN** the fixture with a code block and two diagrams is opened
- **THEN** every request's host is `127.0.0.1`
