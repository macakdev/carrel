# open-first-doc Specification

## Purpose

Carrel reads the served folder, chooses the first document and shows it as text quickly.

## Requirements

### Requirement: Folder scan

The scan SHALL walk the served folder and list its Markdown files (`.md`, `.markdown`) as root-relative paths with `/` separators, in tree order: within a folder, subfolders come first, then files, each sorted by name. It SHALL skip directories whose name starts with `.`, `node_modules` and `.git`, and SHALL NOT follow symbolic links.

#### Scenario: Ignored directories
- **WHEN** a folder holds `a.md`, `.hidden/b.md`, `node_modules/c.md` and `.git/d.md`
- **THEN** the scan lists only `a.md`

#### Scenario: Tree order
- **WHEN** a folder holds `z.md`, `sub/a.md` and `a.md`
- **THEN** the scan lists `sub/a.md`, `a.md`, `z.md`

### Requirement: First document choice

The first document SHALL be `README.md` at the root of the served folder when present, else `index.md` at the root (names compared case-insensitively), else the first file in tree order. When the folder has no Markdown file there SHALL be no first document.

#### Scenario: README wins
- **WHEN** the root holds `a.md`, `index.md` and `README.md`
- **THEN** the first document is `README.md`

#### Scenario: index.md when no README
- **WHEN** the root holds `a.md` and `index.md`
- **THEN** the first document is `index.md`

#### Scenario: Tree order fallback
- **WHEN** the root holds no README.md or index.md, and `sub/a.md` and `z.md`
- **THEN** the first document is `sub/a.md`

#### Scenario: A nested README does not count
- **WHEN** only `docs/README.md` and `z.md` exist and `docs/` sorts first
- **THEN** the first document is the first file in tree order, `docs/README.md`, by the fallback rule and not by the README rule

### Requirement: Document API

`GET /api/doc?path=<root-relative path>` SHALL return JSON `{ "path": <path>, "html": <rendered HTML> }` for a Markdown file inside the served folder. Without `path` it SHALL return the first document, and a folder without Markdown SHALL answer 404. A missing file SHALL answer 404. The route SHALL NOT write into the served folder.

#### Scenario: First document without path
- **WHEN** `GET /api/doc` is requested for a folder with a README.md
- **THEN** the JSON `path` is `README.md` and `html` holds its rendered text

### Requirement: Document path check

A `path` SHALL be refused with 400 when it is absolute, holds a NUL byte, resolves (after symbolic links) outside the served folder, passes through a dot directory or `node_modules`, or does not end in `.md` or `.markdown`.

#### Scenario: Path traversal
- **WHEN** `GET /api/doc?path=../secret.md` is requested
- **THEN** the response is 400 and no file outside the folder is read

#### Scenario: Not Markdown
- **WHEN** `GET /api/doc?path=data.json` is requested
- **THEN** the response is 400

### Requirement: Plain render

Markdown SHALL be rendered on the server by `renderMarkdown` in `src/core/render.ts`; what it renders, how raw HTML is sanitized and how images are served is specified by `render-markdown`. A raw script tag in the source SHALL NOT appear as an element.

#### Scenario: Heading and escaped HTML
- **WHEN** the source is `# Title` and `<script>x</script>`
- **THEN** the HTML holds an `h1` with `Title` and no script element

### Requirement: Page shows the first document

The page at the root URL SHALL show the first document of the served folder as rendered text inside the reader shell (header, tree, document, outline slot), and a folder without Markdown SHALL show the sentence "No Markdown files found in this folder." in the document area. The root URL SHALL be replaced by the first document's path.

#### Scenario: Page text
- **WHEN** the page loads for a folder with README.md
- **THEN** the README's rendered text is visible, the tree lists README.md as current, and the URL is `/README.md`

#### Scenario: Empty folder
- **WHEN** the served folder has no Markdown file
- **THEN** the page shows the sentence "No Markdown files found in this folder."

### Requirement: Time to first document

From process spawn to the first document's text visible in a Playwright page on the printed URL SHALL take under 2 s, as the median of 5 runs against a 200-file fixture served by the built package. `pnpm run ci` SHALL run this measurement, and the served fixture SHALL be byte-identical (hashes and mtimes) after the run.

#### Scenario: 200-file fixture
- **WHEN** the timing test starts the built CLI five times for a generated 200-file folder and measures spawn to the first document's text visible
- **THEN** the median is below 2000 ms and the first document is the folder's README.md
