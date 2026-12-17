# render-rich Specification

## MODIFIED Requirements

### Requirement: Highlighted code blocks

The reader SHALL highlight every fenced code block whose language is in the bundled list with Shiki, in the browser. Highlighting SHALL use CSS variables so that light and dark colors follow `data-theme` without a second pass. A block with an unknown or missing language SHALL stay plain text in a `pre`. The text of a block SHALL NOT change.

#### Scenario: Known language
- **WHEN** the document holds a fence tagged `ts`
- **THEN** the `pre` carries the class `shiki` and its tokens are `span` elements with a color, and the text content equals the source

#### Scenario: Unknown language
- **WHEN** the document holds a fence tagged `nosuchlang`
- **THEN** the block stays a plain `pre` and nothing is thrown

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
