## Why

R-016 (BA-01, AD-26): ID references work only for the fixed prefixes `R`, `AD`, `UC` and `D`. In the owner's repos 137 IDs (IN 63, FR 20, AD 15 and others) are defined only in a table row and never resolve, so mentions of them stay plain text and the definitions get no Linked from. The change replaces the fixed list with any prefix the folder defines at least 3 times, and lets a table row define an ID.

## What Changes

- An ID is `[A-Z]{1,5}-\d{2,5}` standing alone; a prefix is known when the folder defines at least 3 distinct IDs with it (headings, list items, or the first cell of a table row). Tokens such as SHA-256, CWE-78 and UTF-8 stay plain text.
- A table row defines an ID through its first cell, but only when no heading or list item in the folder defines that ID (AD-26: the Decisions format defines each AD in a row and a heading; the heading wins, so there is no new ambiguity).
- `parseDoc` collects every candidate definition per document; `assembleIndex` counts distinct IDs per prefix, drops candidates of prefixes under 3 and drops row candidates of IDs that a heading or list item defines. `hasId` stays a loose pre-check.
- `IdDef.kind` gains `row`; the row's `<tr>` carries an `id` anchor and the sanitizer allowlist permits `tr id` (one hostile case in `test/corpus/`).
- The render marks an ID of a known prefix without a definition as unresolved, as today; an ID of an unknown prefix stays plain text.
- Fixtures: `e2e/fixtures/ids/` gets an Inbox-style table (IN-NNN), a Decisions-style table plus headings (AD-NN, AD-03 defined by a row and a heading) and non-IDs (SHA-256, CWE-78, UTF-8). The existing tests that assert the fixed prefix list are updated.

## Out of scope

- A config file for prefixes.
- OpenSpec requirement names as IDs.
- Wiki links (R-014).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `id-references`: detection (any known prefix), definitions (table rows), anchors (`tr id`) and the unresolved rule (known prefixes only).

## Impact

- Requirement R-016; decisions AD-26 (replaces AD-11), AD-21, AD-18 (first document stays under 2 s on 10,000 files). No board.
- Code: `src/core/id-refs.ts`, `src/core/doc-index.ts`, `src/core/render.ts`, `src/server/id-index.ts` (unchanged API, follows), `src/server/routes/doc.ts`.
- Tests: `test/id-refs.test.ts`, `test/doc-index.test.ts`, `test/id-index.test.ts`, `test/hostile.test.ts` with a new corpus file, `e2e/id-references.spec.ts`, `e2e/fixtures/ids/`.
- No new dependency.
