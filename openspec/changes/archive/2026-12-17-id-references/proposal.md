# Proposal: id-references

## Why

R-013 asks that IDs such as R-012 or AD-03 in the text of a doc link to the heading or list item that defines them, because the owner's docs reference each other by ID and not by link (AD-11). Today an ID is plain text, an unknown ID looks like a known one, and the backlink index in `src/core/doc-index.ts` only records which documents mention `R-` or `AD-` text, not where an ID is defined. This change serves all three R-013 criteria: an ID in doc text is a link to its definition, an unresolved ID is marked like a broken link and an ambiguous one names its candidates, and IDs count in Linked from.

## What Changes

- `src/core/id-refs.ts` (new): the ID pattern for `R-NNN`, `AD-NN`, `UC-NN` and `D-NN`, and the finder of definitions (a heading or a list item whose text begins with the ID) in a parsed document.
- `src/core/doc-index.ts`: `parseDoc` reports the definitions (ID, path, heading anchor or list-item anchor) and the ID references of the document (text outside code, links and the defining ID itself). `buildDocIndex` builds the definition index and counts a reference as an edge from the referencing document to the defining document in `links.outgoing` and `links.incoming`; `links.ids` maps an ID to the documents that reference it.
- `src/core/render.ts`: a core rule `id_refs` rewrites IDs in text to links `/<path>#<anchor>`; an unresolved ID becomes the `span.broken-link` marker (words "unresolved ID"); an ambiguous ID is shown with its candidate links. `renderMarkdown` takes an optional `ids` resolver; the sanitizer allowlist grows by `id` on `li` and the classes `id-ambiguous`, `id-candidates`.
- `src/server/routes/doc.ts` and a new `src/server/id-index.ts`: build the definition index lazily from the served folder on the first document that contains an ID, keep it in memory for a few seconds, and pass it to the render.
- Tests: unit tests for the finder, the index and the render, a doc-API test, an e2e on a product-style fixture with a screenshot of a resolved and an unresolved ID.

## Out of scope

- Other ID schemes (`IN-`, `V-`, `G-`, custom patterns).
- Wiki links (`[[page]]`).
- The Linked from UI (the next change, `linked-from`, reads the index built here).

## Capabilities

### New Capabilities

- `id-references`: ID detection, the definition index, resolution to links, the unresolved and ambiguous markers, and ID edges in the backlink index.

### Modified Capabilities

None. The sanitizer's tag and scheme rules are unchanged; the new attribute and classes are covered by the new capability.

## Impact

- Requirements: R-013 (all three criteria).
- Decisions: AD-11 (ID resolution), AD-03 (no new URL scheme, sanitizer stays the last step, the folder is only read).
- Boards: none (no board). The unresolved marker follows Design Principle 5 (not colour alone).
- Code: new `src/core/id-refs.ts`, `src/server/id-index.ts`; changed `src/core/doc-index.ts`, `src/core/render.ts`, `src/server/routes/doc.ts`, `src/ui/doc.css`; `test/`, `e2e/`, `e2e/fixtures/ids/`. `product/` is not touched.
- Verification: V1 (Vitest on the fixture, including the owner-style product fixture), V2 (screenshot of a resolved and an unresolved ID).
