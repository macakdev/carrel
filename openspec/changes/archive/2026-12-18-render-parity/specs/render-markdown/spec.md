# render-markdown (delta)

## ADDED Requirements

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

## REMOVED Requirements

### Requirement: Quiet frontmatter

**Reason:** replaced by "Frontmatter as chips" (AD-33); the block is now parsed as YAML.
