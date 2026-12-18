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

### Requirement: GitHub alerts as tinted cards

A blockquote whose first line is `[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` or `[!CAUTION]` (any letter case) SHALL render as `div.markdown-alert.markdown-alert-<kind>` with `role="note"`, a text label `span.markdown-alert-title` (Note, Tip, Important, Warning, Caution) and the remaining content in `div.markdown-alert-body`. The marker line is not shown. Any other blockquote stays a blockquote. Text and label colours SHALL have AA contrast (4.5:1) on the card in both themes.

#### Scenario: Alert
- **WHEN** the source is `> [!WARNING]\n> Keep it lazy.`
- **THEN** the HTML holds `div.markdown-alert-warning` with the label `Warning` and the text `Keep it lazy.`, and no `[!WARNING]`

#### Scenario: Plain blockquote
- **WHEN** the source is `> [!NOPE]\n> text`
- **THEN** the HTML holds a `blockquote` and no `markdown-alert`

### Requirement: Footnotes, mark and emoji

`[^1]` references SHALL render as `sup.footnote-ref` (with an id) holding a link to the note; the notes SHALL render in `section.footnotes` as `li.footnote-item` (with an id) with a back link `a.footnote-backref` to the reference. `==text==` SHALL render as `mark`. Emoji shortcodes such as `:tada:` SHALL render as the emoji; text shortcuts such as `:)` stay text; code is untouched.

#### Scenario: Footnote round trip
- **WHEN** the source is `A[^1]\n\n[^1]: Note.`
- **THEN** the reference links to the `li` holding `Note.` and the note's back link points at the reference's id

#### Scenario: Mark and emoji
- **WHEN** the source is `==hi== :tada:` and `` `:tada:` ``
- **THEN** the HTML has `<mark>hi</mark>` and the emoji, and the code span still reads `:tada:`

### Requirement: Math as source markup

`$…$` SHALL render as `span.math.math-inline` and `$$…$$` (in a paragraph or as a block) as `div.math.math-display` (`span` inline); the element holds the escaped source and nothing else (KaTeX runs in the browser). `$` followed by whitespace or digits-money (`$5 and $10`) and `\$` stay text. Math inside code is untouched.

#### Scenario: Inline and display
- **WHEN** the source is `Cost $O(n)$ and\n\n$$\nx^2\n$$`
- **THEN** the HTML has `<span class="math math-inline">O(n)</span>` and a `div.math-display` holding `x^2`

#### Scenario: Money is not math
- **WHEN** the source is `It costs $5 and $10.`
- **THEN** the HTML has no `.math` element

### Requirement: Frontmatter as chips

A frontmatter block that parses as a YAML mapping SHALL render under the first H1 (at the top without one) as `div.fm-chips` of `span.fm-chip` chips and a closed `details.frontmatter` ("all properties") holding a key/value `table` of every key. A block that is not a valid YAML mapping SHALL render as the closed `details.frontmatter` with the escaped raw text. A document without frontmatter shows nothing extra.

#### Scenario: Chips
- **WHEN** the source is `---\nstatus: approved\ntags: [a, b]\n---\n# T\ntext`
- **THEN** the HTML has `h1` `T`, then `fm-chips` with chips `approved`, `a`, `b`, then `details.frontmatter` with the summary `all properties` and a table row `tags`

#### Scenario: Chip rules
- **WHEN** the frontmatter has scalars, a list and a nested mapping
- **THEN** a scalar is a chip "key: value" (`status` by value), a list gives one chip per scalar item, at most 8 chips appear and a nested mapping appears only in the table

#### Scenario: Invalid YAML
- **WHEN** the source is `---\na: [unclosed\n---\n# T`
- **THEN** the HTML has `details.frontmatter` with the summary `Frontmatter` and `a: [unclosed` in a `pre`, and no `fm-chip`

### Requirement: Sanitizer allowlist for rich markup

The allowlist SHALL grow only by `sup`, `section`, `mark`, `div` and `span` classes `markdown-alert*`, `math*` and `fm-*`, `role` on the alert `div`, the classes `footnote-ref`, `footnote-item`, `footnote-backref`, `footnotes`, `footnotes-list`, `footnotes-sep` and `id` on `sup`. Hostile Markdown in `test/corpus/` (alerts, footnotes, math) SHALL stay sanitised.

#### Scenario: Hostile corpus
- **WHEN** the corpus files for alerts, footnotes and math are rendered
- **THEN** no `script`, `iframe`, event handler or `javascript:` link remains
