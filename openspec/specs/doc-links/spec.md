# doc-links Specification

## Purpose

TBD - created by archiving change doc-links. Update Purpose after archive.

## Requirements

### Requirement: Link resolution

`src/core/links.ts` SHALL export `resolveLink(docPath, href)` that classifies a link target of the document at root-relative `docPath` as `external` (has a scheme or starts with `//`), `internal` with `{ target, anchor }` (relative, resolved against the document's folder, percent-decoded, `target` root-relative, `anchor` the text after `#`, a bare `#x` meaning the document itself) or `outside` (empty, leaving the root, absolute, backslash or NUL).

#### Scenario: Relative link with anchor
- **WHEN** `docs/a.md` links to `../b/c.md#sec`
- **THEN** the result is `internal` with target `b/c.md` and anchor `sec`

#### Scenario: Same-document anchor
- **WHEN** `docs/a.md` links to `#intro`
- **THEN** the result is `internal` with target `docs/a.md` and anchor `intro`

#### Scenario: External and outside
- **WHEN** a link is `https://example.com/x`, and another is `../../etc/passwd` from `a.md`
- **THEN** the first is `external` and the second is `outside`

### Requirement: Links open in place at the anchor

The render SHALL rewrite an `internal` Markdown link to an existing Markdown document to `href="/<percent-encoded path>#<anchor>"` (no `#` when the anchor is empty). A plain primary click on it SHALL show the target without a page reload, push a history entry holding path and hash, and scroll the element with that `id` into view; a click with a modifier key keeps the browser default. A document loaded at a URL with a hash, and Back and Forward, SHALL scroll to that element when it exists.

#### Scenario: Link to another document's section
- **WHEN** `a.md` holds `[x](b.md#second)` and `b.md` has a heading `Second` below the fold, and the reader clicks the link
- **THEN** the URL becomes `/b.md#second`, the page was not reloaded, `b.md` is shown and the `Second` heading is in the viewport

#### Scenario: Link to a document without anchor
- **WHEN** the link is `[x](b.md)`
- **THEN** the rewritten `href` is `/b.md`

### Requirement: Broken links are marked and inert

A link to a target that is not an existing Markdown document of the served folder (missing, in an ignored folder, not Markdown, a directory, or `outside`) SHALL render as `<span class="broken-link" title="Broken link: <target>">` holding a warning icon, the link text and the visible text `(broken link)`, with no `href`, so it does not navigate and the marking does not rely on colour alone. Existence is decided by the path jail and `isMarkdown`; a missing anchor does not make a link broken.

#### Scenario: Missing target
- **WHEN** `a.md` holds `[gone](missing.md)` and `missing.md` does not exist
- **THEN** the HTML holds a `span.broken-link` with the text `gone`, an icon and `(broken link)`, a `title` starting `Broken link:` and no `a` element for it

#### Scenario: Inert in the browser
- **WHEN** the reader clicks the broken span
- **THEN** the URL and the shown document do not change

#### Scenario: Not Markdown or outside the root
- **WHEN** links are `[i](pic.png)` where `pic.png` exists and `[e](../../x.md)`
- **THEN** both render as `span.broken-link`

### Requirement: External links open in a new tab

An `a` element whose `href` uses `http` or `https` SHALL carry `target="_blank"` and `rel="noopener noreferrer"`. No other `a` element SHALL carry `target`. Any `target` or `rel` written by the author on another link SHALL be removed. The sanitizer SHALL keep its tag list and URL schemes; only `target`, `rel` and the classes `broken-link` and `broken-note` on `span` are added.

#### Scenario: External link
- **WHEN** the source is `[site](https://example.com/p)`
- **THEN** the HTML link has `target="_blank"` and `rel="noopener noreferrer"`

#### Scenario: Author-written target
- **WHEN** the source holds raw HTML `<a href="b.md" target="_blank">x</a>`
- **THEN** the output link has no `target`

#### Scenario: javascript scheme still removed
- **WHEN** the source is `[x](javascript:alert(1))`
- **THEN** the output has no `javascript:` URL
