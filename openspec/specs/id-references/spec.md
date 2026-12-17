# id-references Specification

## Purpose

TBD - created by archiving change id-references. Update Purpose after archive.

## Requirements

### Requirement: ID detection and definitions

An ID SHALL be `R-`, `AD-`, `UC-` or `D-` followed by digits, standing alone. A definition SHALL be a heading or a list item whose text begins with an ID. `parseDoc` SHALL report each document's definitions (ID and anchor) and references.

#### Scenario: Definitions
- **WHEN** a document holds the heading `### R-013 ID references` and the list item `- AD-11 Minimal ID references`
- **THEN** it defines `R-013` with the heading's id as anchor and `AD-11` with a list-item anchor

#### Scenario: Not an ID
- **WHEN** the text holds `` `R-013` ``, `AD-11` inside a fenced block, `PAD-11`, `R-` and `see-R-5`
- **THEN** none of them is a reference

#### Scenario: Not a reference
- **WHEN** an ID is in link text, or is the leading ID of its own definition
- **THEN** it is not a reference

### Requirement: IDs link to their definition

The render SHALL rewrite each reference whose ID has exactly one definition to `<a href="/<percent-encoded path>#<anchor>">` showing the ID, in the same form as a document link. A reference to a definition in the same document SHALL link to its anchor in that document. The defining heading or list item SHALL keep its ID as plain text. The anchor of a list item is its `id` attribute, which the sanitizer SHALL allow on `li`.

#### Scenario: Link to a heading in another document
- **WHEN** `a.md` says `See R-013.` and `req/r.md` has the heading `### R-013 ID references`
- **THEN** the HTML holds `<a href="/req/r.md#r-013-id-references">R-013</a>`

#### Scenario: Link to a list item
- **WHEN** `b.md` has the list item `- D-04 Use MiniSearch` and `a.md` says `D-04`
- **THEN** the link targets `/b.md#` followed by the id carried by that `li`

### Requirement: Unresolved and ambiguous IDs

A reference whose ID has no definition SHALL render as `<span class="broken-link" title="Unresolved ID: <id>">` holding the warning icon, the ID and the visible text `(unresolved ID)`. A reference whose ID has more than one definition SHALL render as `<span class="id-ambiguous" title="Defined in several places: <paths>">` holding the ID, followed by `<span class="id-candidates">` with one link per candidate, in tree order. Neither marker relies on colour alone.

#### Scenario: Unknown ID
- **WHEN** the text says `R-999` and no document defines it
- **THEN** the HTML holds a `span.broken-link` with `R-999`, the icon and `(unresolved ID)`, and no `a` for it

#### Scenario: Two definitions
- **WHEN** `R-001` is defined in `x.md` and `y.md` and `z.md` says `R-001`
- **THEN** the HTML holds `span.id-ambiguous` with the text `R-001` and links to both definitions

### Requirement: IDs count in the backlink index

`buildDocIndex` SHALL add an edge from a referencing document to each document that defines a referenced ID in `links.outgoing` and `links.incoming`, map each referenced ID to its referencing documents in `links.ids`, and count unresolved references in `unresolvedIds`.

#### Scenario: Backlink from an ID
- **WHEN** `a.md` says `R-013` and `r.md` defines `R-013`
- **THEN** `links.incoming.get("r.md")` holds `a.md` and `links.ids.get("R-013")` holds `a.md`

#### Scenario: Unresolved counted
- **WHEN** `a.md` says `R-999` and nothing defines it
- **THEN** `unresolvedIds` is 1 and no edge was added

### Requirement: Index scope on the server

The doc route SHALL resolve IDs against all Markdown documents of the served folder, building the definition index lazily the first time a requested document contains an ID, keeping it in memory, and rebuilding it when it is older than five seconds. A document without an ID SHALL not trigger a build. The folder SHALL not be written to.

#### Scenario: Cross-document resolution through the API
- **WHEN** `/api/doc?path=a.md` is requested and `a.md` says `AD-11` defined in `arch/d.md`
- **THEN** the returned HTML links to `/arch/d.md#<anchor>`

#### Scenario: Own definition and ambiguity
- **WHEN** a document references an ID it defines itself, and another ID defined in two documents
- **THEN** the first adds no edge and the second adds an edge to both defining documents
