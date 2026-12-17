# render-markdown Specification

## Purpose

TBD - created by archiving change render-markdown. Update Purpose after archive.

## Requirements

### Requirement: GFM tables and task lists

The render SHALL turn GFM tables into `table` elements and task list items (`- [ ] a`, `- [x] b`) into list items holding a disabled checkbox, checked for `[x]`.

#### Scenario: Table
- **WHEN** the source is a pipe table with a header row and one body row
- **THEN** the HTML holds a `table` with a `thead` and a `tbody` row

#### Scenario: Task list
- **WHEN** the source is `- [ ] open` and `- [x] done`
- **THEN** the HTML holds two disabled checkboxes, the second one checked, and the text `open` and `done`

### Requirement: Heading ids

Every heading SHALL carry an `id` made from its text: lower case, letters and digits kept, other runs replaced by one `-`, no leading or trailing `-`. A repeated id in one document SHALL get `-1`, `-2` and so on.

#### Scenario: Slug
- **WHEN** the source is `## Hello, World!`
- **THEN** the heading has `id="hello-world"`

#### Scenario: Repeated heading
- **WHEN** two headings read `Notes`
- **THEN** their ids are `notes` and `notes-1`

### Requirement: Quiet frontmatter

A document that begins with a `---` line and has a closing `---` line SHALL have that block removed from the body and shown first as `<details class="frontmatter">` (closed) with the summary `Frontmatter` and the block text escaped in a `pre`. A document without such a block SHALL show nothing extra. The block SHALL NOT be parsed as YAML.

#### Scenario: Frontmatter collapsed
- **WHEN** the source is `---\ntitle: A\n---\n# Body`
- **THEN** the HTML starts with a closed `details` holding `title: A`, followed by an `h1` `Body`, and `title: A` is not rendered as a paragraph or a thematic break

### Requirement: Named sanitizer

Raw HTML in a document SHALL be allowed into the render and then cleaned by `sanitize-html` with an explicit allowlist of tags and attributes. `script`, `style`, `iframe`, `object`, `embed`, `form`, event-handler attributes, `style` attributes and URL schemes other than `http`, `https`, `mailto` and `tel` SHALL NOT appear in the output. The sanitizer and the reason for it SHALL be recorded in a comment in `src/core/render.ts`.

#### Scenario: Script removed
- **WHEN** the source holds `<script>alert(1)</script>` and `<p onclick="x()">hi</p>`
- **THEN** the HTML holds no `script` element and no `onclick` attribute, and keeps the paragraph text `hi`

#### Scenario: javascript link removed
- **WHEN** the source is `[x](javascript:alert(1))`
- **THEN** the HTML holds no `javascript:` URL

### Requirement: Image sources

A relative `<img src>` SHALL be rewritten to `/api/asset?path=<root-relative path>`, resolved against the folder of the document. An `img` whose `src` has a scheme or starts with `//` SHALL lose its `src`, so rendering a document makes no network request. A relative path that leaves the folder SHALL lose its `src`.

#### Scenario: Relative image
- **WHEN** `docs/a.md` holds `![x](img/p.svg)`
- **THEN** the `img` has `src="/api/asset?path=docs%2Fimg%2Fp.svg"`

#### Scenario: Remote image
- **WHEN** a document holds `![x](https://example.com/p.png)`
- **THEN** the `img` has no `src`

### Requirement: Asset route

`GET /api/asset?path=<root-relative path>` SHALL return the bytes of an image file inside the served folder with the type of its extension (`png`, `jpg`, `jpeg`, `gif`, `webp`, `avif`, `svg`). It SHALL apply the path checks of the document route (answer 400), answer 400 for any other extension and 404 for a missing file. Responses SHALL carry `X-Content-Type-Options: nosniff` and `Content-Security-Policy: sandbox`. The route SHALL NOT write into the served folder.

#### Scenario: Image served
- **WHEN** `GET /api/asset?path=img/p.svg` is requested and the file exists
- **THEN** the answer is 200 with `image/svg+xml` and the file bytes

#### Scenario: Outside the folder
- **WHEN** `GET /api/asset?path=../secret.png` is requested
- **THEN** the answer is 400

#### Scenario: Not an image
- **WHEN** `GET /api/asset?path=notes.md` is requested
- **THEN** the answer is 400

### Requirement: Fixture document in the browser

A fixture document with a table, a task list, frontmatter, a raw `<script>` and a relative image SHALL show the table, the checkboxes, a closed frontmatter block and the image, and the script SHALL NOT run.

#### Scenario: Fixture in Chromium
- **WHEN** the built package serves the fixture folder and Chromium opens the page
- **THEN** a `table` and two checkboxes are visible, `details.frontmatter` is closed, the image has a nonzero `naturalWidth`, and `window.__pwned` is undefined
