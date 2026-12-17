# linked-from Specification

## Purpose

Show, at the end of every document, which other documents of the served folder link to it, by Markdown link or ID reference, with a line of context.

## Requirements

### Requirement: Backlinks in the doc API

`GET /api/doc?path=<doc>` SHALL return `linkedFrom`: one entry per other document that links to the requested one by a Markdown link or by an ID reference to an ID the requested document defines (AD-11). An entry SHALL hold the linking document's `path` and `title` and a `context` made of the text before, the text of, and the text after the reference, taken from the linking document. Entries SHALL be in tree order. A document SHALL NOT list itself.

#### Scenario: Two linking documents
- **WHEN** `a1.md` says `See [B](b.md) for the details.` and `a2.md` says `Details in [the B doc](b.md#top).`
- **THEN** the response for `b.md` lists `a1.md` and `a2.md`, each with a context that contains its sentence and whose `text` is the link text

#### Scenario: ID reference counts
- **WHEN** `req.md` has the heading `### R-007 Linked from` and `plan.md` says `Needed for R-007.`
- **THEN** the response for `req.md` lists `plan.md` with a context around `R-007`

#### Scenario: No backlink
- **WHEN** no other document links to `lonely.md`
- **THEN** `linkedFrom` for it is an empty list

#### Scenario: Self link and broken link
- **WHEN** a document links to itself or to a file that does not exist
- **THEN** neither produces an entry

### Requirement: Backlink response modes

With `linked=0` the response of `/api/doc` SHALL omit `linkedFrom`; with `linked=only` it SHALL hold only `path` and `linkedFrom`. The list SHALL hold at most 50 entries and `linkedFromTotal` SHALL give the full count.

#### Scenario: Modes
- **WHEN** `b.md` is requested with no `linked`, with `linked=0` and with `linked=only`
- **THEN** the first has the document and `linkedFrom`, the second has the document without `linkedFrom`, the third has only `path` and `linkedFrom`

#### Scenario: Cap
- **WHEN** 60 documents link to `b.md`
- **THEN** `linkedFrom` has 50 entries and `linkedFromTotal` is 60

### Requirement: Linked-from section

The reader SHALL show a "Linked from" section at the end of the open document once the list has arrived: the heading "Linked from N docs" and one link per entry (title, then path and context line), or the text "No other doc links here" when the list is empty. A click on an entry SHALL open that document in place. The context SHALL be shown as text, never as markup.

#### Scenario: Entries
- **WHEN** B is open and A1 and A2 link to it
- **THEN** the end of the document reads "Linked from 2 docs" with two clickable entries, each showing its path and a context line

#### Scenario: Empty
- **WHEN** a document with no backlink is open
- **THEN** the section reads "No other doc links here"

#### Scenario: Markup in context
- **WHEN** the linking document contains `<img src=x onerror=alert(1)>` in the sentence around the link
- **THEN** the section shows the characters, and nothing in the page is executed

### Requirement: Document first, section after

The server SHALL render a document without waiting for the link index when the document holds no ID reference. The section SHALL appear after the document is visible (AD-18).

#### Scenario: Document visible before the list
- **WHEN** a document is opened on a 10,000-file folder
- **THEN** the document is visible before the Linked-from section is

### Requirement: Real-folder coverage

On the fixture `e2e/fixtures/real-product/`, a copy of a real `product/` folder, at least 10 documents SHALL list a linking document other than the map.

#### Scenario: Real product folder
- **WHEN** `/api/doc` is requested for every document of the fixture
- **THEN** at least 10 of them have an entry whose path is not `00-Map.md`
