# id-references Specification

## Purpose

TBD - created by archiving change id-references. Update Purpose after archive.

## Requirements

### Requirement: ID detection and definitions

An ID SHALL be `[A-Z]{1,5}-\d{2,5}` standing alone, with a prefix the served folder defines at least 3 times (distinct IDs). A definition SHALL be a heading or list item that begins with an ID, or a table body row whose first cell does; a row SHALL define an ID only when no heading or list item does. `parseDoc` SHALL report candidates (ID, anchor, kind) and `buildDocIndex` SHALL drop those of unknown prefixes and the superseded rows.

#### Scenario: Definitions
- **WHEN** a document holds the heading `### R-013 ID references` and the list item `- AD-11 Minimal ID references`
- **THEN** it defines `R-013` with the heading's id as anchor and `AD-11` with a list-item anchor

#### Scenario: Table row defines an ID
- **WHEN** `inbox.md` has a table whose body row starts with the cell `IN-033`, the folder defines at least 3 distinct `IN-` IDs, and `a.md` says `IN-033`
- **THEN** `IN-033` is defined by the row in `inbox.md`, the mention in `a.md` links to that row, and `inbox.md` lists `a.md` in Linked from

#### Scenario: Heading wins over a row
- **WHEN** `AD-03` is defined by a table row in `decisions.md` and by the heading `### AD-03` in `design.md`, and `a.md` says `AD-03`
- **THEN** the index holds one definition of `AD-03`, the heading, and the mention links to it without an ambiguity marker

#### Scenario: Prefix below three IDs
- **WHEN** a list item starts with `SHA-256` or `CWE-78` and the folder defines fewer than 3 distinct IDs with that prefix
- **THEN** the token is neither a definition nor a reference and stays plain text

#### Scenario: Not an ID
- **WHEN** the text holds `` `R-013` ``, `AD-11` inside a fenced block, `PAD-11`, `R-`, `see-R-5`, `R-1` (one digit) and `AD-123456`
- **THEN** none of them is a reference

#### Scenario: Not a reference
- **WHEN** an ID is in link text, or is the leading ID of its own definition
- **THEN** it is not a reference

### Requirement: IDs link to their definition

The render SHALL rewrite each reference whose ID has exactly one definition to `<a href="/<percent-encoded path>#<anchor>">` showing the ID, in the same form as a document link. The defining element SHALL keep its ID as plain text. The anchor of a list item is its `id` attribute and that of a table row the `id` of its `tr`; the sanitizer SHALL allow `id` on `li` and `tr`.

#### Scenario: Link to a heading in another document
- **WHEN** `a.md` says `See R-013.` and `req/r.md` has the heading `### R-013 ID references`
- **THEN** the HTML holds `<a href="/req/r.md#r-013-id-references">R-013</a>`

#### Scenario: Link to a list item
- **WHEN** `b.md` has the list item `- D-04 Use MiniSearch` and `a.md` says `D-04`
- **THEN** the link targets `/b.md#` followed by the id carried by that `li`

#### Scenario: Link to a table row
- **WHEN** `inbox.md` defines `IN-033` in a table row and `a.md` says `IN-033`
- **THEN** the link targets `/inbox.md#` followed by the id carried by that `tr`

#### Scenario: Hostile row id
- **WHEN** a document holds raw HTML `<tr id="x" onclick="alert(1)">`
- **THEN** the sanitized output keeps `id` and drops `onclick`

### Requirement: Unresolved and ambiguous IDs

A reference of a known prefix without a definition SHALL render as `span.broken-link` with the warning icon, the ID and the text `(unresolved ID)`. One with several definitions SHALL render as `span.id-ambiguous` followed by `span.id-candidates` with one link per candidate, in tree order. A token of an unknown prefix SHALL stay plain text. Neither marker relies on colour alone.

#### Scenario: Unknown ID
- **WHEN** the text says `R-999`, the prefix `R` is known and no document defines `R-999`
- **THEN** the HTML holds a `span.broken-link` with `R-999`, the icon and `(unresolved ID)`, and no `a` for it

#### Scenario: Two definitions
- **WHEN** `R-001` is defined in `x.md` and `y.md` and `z.md` says `R-001`
- **THEN** the HTML holds `span.id-ambiguous` with the text `R-001` and links to both definitions

#### Scenario: Unknown prefix stays plain
- **WHEN** the text says `SHA-256` and the folder defines fewer than 3 distinct `SHA-` IDs
- **THEN** the HTML holds `SHA-256` as plain text, with no link and no marker

### Requirement: IDs count in the backlink index

`buildDocIndex` SHALL add an edge from a referencing document to each document that defines a referenced ID of a known prefix in `links.outgoing` and `links.incoming`, map each such referenced ID to its referencing documents in `links.ids`, and count unresolved references in `unresolvedIds`. References of unknown prefixes SHALL add no edge and no count.

#### Scenario: Backlink from an ID
- **WHEN** `a.md` says `R-013` and `r.md` defines `R-013`
- **THEN** `links.incoming.get("r.md")` holds `a.md` and `links.ids.get("R-013")` holds `a.md`

#### Scenario: Unresolved counted
- **WHEN** `a.md` says `R-999`, the prefix `R` is known and nothing defines `R-999`
- **THEN** `unresolvedIds` is 1 and no edge was added

#### Scenario: Unknown prefix not counted
- **WHEN** `a.md` says `SHA-256` and the prefix is not known
- **THEN** `unresolvedIds` is unchanged and `links.ids` has no entry for it

### Requirement: Index scope on the server

The doc route SHALL resolve IDs against all Markdown documents of the served folder, building the definition index lazily the first time a requested document contains an ID, keeping it in memory, and rebuilding it when it is older than five seconds. A document without an ID SHALL not trigger a build. The folder SHALL not be written to.

#### Scenario: Cross-document resolution through the API
- **WHEN** `/api/doc?path=a.md` is requested and `a.md` says `AD-11` defined in `arch/d.md`
- **THEN** the returned HTML links to `/arch/d.md#<anchor>`

#### Scenario: Own definition and ambiguity
- **WHEN** a document references an ID it defines itself, and another ID defined in two documents
- **THEN** the first adds no edge and the second adds an edge to both defining documents

### Requirement: First document stays fast

On the 10,000-file fixture the first document SHALL stay readable in under 2 seconds with the generalised IDs.

#### Scenario: Scale
- **WHEN** `e2e/scale-10k.spec.ts` runs unchanged on the 10,000-file fixture
- **THEN** it passes
