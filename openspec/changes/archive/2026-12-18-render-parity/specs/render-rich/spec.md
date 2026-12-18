# render-rich (delta)

## ADDED Requirements

### Requirement: Math with KaTeX, loaded lazily

The browser SHALL render each `.math` element with KaTeX from its text (display mode for `.math-display`), loading `katex` and its stylesheet by dynamic import only when the document has at least one `.math` element. Invalid math SHALL keep its source visible and add an error note (`span.math-error`) with the KaTeX message; the other formulas still render. No request for KaTeX is made for a document without math.

#### Scenario: Math renders
- **WHEN** a document with `$x^2$` is open
- **THEN** the span holds a `.katex` element

#### Scenario: No KaTeX without math
- **WHEN** a document without math is open
- **THEN** no request URL contains `katex`

#### Scenario: Invalid math
- **WHEN** a document holds `$\frac{$`
- **THEN** the source is still visible with an error note and no `.katex` element

### Requirement: Code header bar and copy

Each code block (except Mermaid) SHALL get a header bar showing the language (empty when none) and a `Copy` button that copies the block's text to the clipboard and shows `Copied` for about 1.5 s. Highlighting leaves the copied text unchanged.

#### Scenario: Copy
- **WHEN** the reader clicks Copy on a ts block
- **THEN** the clipboard holds the block's exact code

### Requirement: Heading copy-link

Each heading with an id SHALL get a button "Copy link to this heading" at its right end, visible on hover and keyboard focus of the heading, that copies the document URL with `#<id>`.

#### Scenario: Copy link
- **WHEN** the reader hovers `## Alerts` and clicks the button
- **THEN** the clipboard holds `<origin>/<doc path>#alerts`

### Requirement: Print

Under print media the tree, outline, header and search SHALL be hidden and the page printed in the light palette even when `data-theme="dark"`; copy buttons are hidden.

#### Scenario: Print from dark
- **WHEN** the theme is dark and print media is emulated
- **THEN** the nav, aside, header and search are not displayed and the body background is light

### Requirement: More Shiki languages

Code fences tagged toml, dockerfile (docker), c, cpp (c++), csharp (c#, cs), ruby (rb), php, xml and graphql (gql) SHALL be highlighted, each language a lazy chunk loaded only when a block uses it.

#### Scenario: Languages
- **WHEN** `languageOf("language-toml")` and `languageOf("language-c++")` are asked
- **THEN** they return `toml` and `cpp`
