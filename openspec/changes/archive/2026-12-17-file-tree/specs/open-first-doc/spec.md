# open-first-doc Delta

## MODIFIED Requirements

### Requirement: Page shows the first document

The page at the root URL SHALL show the first document of the served folder as rendered text inside the reader shell (header, tree, document, outline slot), and a folder without Markdown SHALL show the sentence "No Markdown files found in this folder." in the document area. The root URL SHALL be replaced by the first document's path.

#### Scenario: Page text
- **WHEN** the page loads for a folder with README.md
- **THEN** the README's rendered text is visible, the tree lists README.md as current, and the URL is `/README.md`

#### Scenario: Empty folder
- **WHEN** the served folder has no Markdown file
- **THEN** the page shows the sentence "No Markdown files found in this folder."
