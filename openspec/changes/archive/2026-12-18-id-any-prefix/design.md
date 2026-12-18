## Context

`src/core/id-refs.ts` knows a fixed list (`R|AD|UC|D` plus digits). `parseDoc` (`src/core/doc-index.ts`) reports each document's definitions and references; `assembleIndex` merges them into `DocIndex.defs`; the render rule `id_refs` (`src/core/render.ts`) calls `findDefs` again on the same tokens and rewrites references through `opts.ids`. See proposal.md for why (R-016, AD-26).

The prefix rule needs the whole folder, which a single document does not have. So `parseDoc` stays per document and collects every candidate; the folder-wide decisions (known prefix, row versus heading) are made in `assembleIndex`, which already runs over all documents and is rerun by the watched index after each batch.

## Goals / Non-Goals

- Goals: any prefix the folder defines 3 times links; table rows define; no new ambiguity; first document under 2 s on 10,000 files.
- Non-Goals: config file for prefixes, OpenSpec requirement names as IDs, wiki links (R-014), a per-document prefix rule.

## Decisions

1. **Regex**: `ID = [A-Z]{1,5}-\d{2,5}`, with the existing lookbehind `(?<![\w-])` and lookahead `(?!\w)`. `hasId` keeps using it as the loose pre-check (it cannot know the prefixes), so a document with `SHA-256` triggers an index build that then finds the prefix unknown. Alternative: no pre-check; rejected because documents without any ID-like token must not build the index (AD-21).
2. **Candidates in `parseDoc`**: `DocInfo.defs` keeps its shape and gains `kind`; it holds every candidate. `DocInfo.ids` holds every ID-like reference. Alternative: filter in `parseDoc` with a global prefix set; rejected, it has no folder view and would break the watched per-file patching.
3. **Folder-wide filter in `assembleIndex`**: count distinct IDs per prefix over all candidates (heading, item and row alike); a prefix with 3 or more is known. An ID's effective definitions are its heading and item candidates, or, when there are none, its row candidates. The result is `DocIndex.defs` (ID to targets in tree order), `DocIndex.prefixes` (known set) and `DocIndex.docDefs` (path to the effective `{ id, anchor }` list, used by the Linked from context in `src/server/routes/doc.ts` instead of `DocInfo.defs`). `DocInfo` objects are not mutated, so the watched index can re-assemble from the same map. References of an unknown prefix add no edge, no `links.ids` entry and no `unresolvedIds`. A row ID counts toward the prefix threshold even when a heading also defines it, as a distinct ID counted once.
4. **Rows**: in `findDefs`, a `tr_open` inside `tbody` whose first `td` has an inline beginning with an ID is a `row` candidate. `index` is the `tr_open` token, `inline` the cell's inline. The header row is a `th` row and never defines. Anchor `id-<id lower>` with the same per-document counter as list items, so anchors stay unique when both kinds repeat. The row's ID in the cell stays plain text (it is the leading ID of its inline, as for items).
5. **Render**: `opts.ids` becomes `(id) => IdTarget[] | null`; `null` means unknown prefix, so the token stays text (`idTargets` in `src/core/links.ts` returns `null` when `index.prefixes` lacks the prefix). `id_refs` sets an `id` attribute on a list item or `tr` only when the resolver's targets for that ID include this document and that anchor, so a row that lost to a heading carries no id. Alternative: always set it; rejected, it would write ids nobody links to.
6. **Sanitizer**: `tr: ["id"]` in the allowlist; one corpus case `test/corpus/tr-id.md` keeps `onclick` on a `tr` out.
7. **Unknown definitions of known prefixes** are unchanged: a reference without a definition is unresolved.

## Risks / Trade-offs

- Documents with many ID-like tokens (hashes, `UTF-8`) make `hasId` true and build the index on first view: the build is already paid once per 5 s, and the scale e2e measures the first document, which has no IDs on the hot path. Mitigation: `e2e/scale-10k.spec.ts` unchanged and green; the median-of-5 time target holds.
- Prefix counting shifts when a document is added or removed (a prefix may drop below 3). Accepted: the index is recomputed per assemble.
- A third table-defined ID of a prefix flips all earlier mentions to links; accepted, it is the rule of AD-26.

## Agent decisions

- Candidates stay per document and the folder filter lives in `assembleIndex` (decision 3); the alternative of filtering in `parseDoc` was not taken.
- `DocIndex` gains `prefixes` and `docDefs` rather than mutating `DocInfo.defs`, so the watched index stays patchable.
- V2 result is not a strict "0 new ambiguous": none among IDs of the old prefixes, but 14 under newly linked prefixes whose definitions are genuinely duplicated in the folder. Not narrowed away (AD-26 says a row defines when its first cell begins with the ID); reported in `report.json` notes for the owner.
- Anchors of rows use `id-<id>` with the shared counter (decision 4), like list items.

## Measured values

- First document on 10,000 files (`e2e/scale-10k.spec.ts`, unchanged, median of 5): 1576 ms (runs 1576, 1610, 1565, 1577, 1565); budget 2 s. 200-file first document: median 222 ms.
- V2 on a temporary copy of `product/` (outside the repo, not committed), IDs defined before (base commit) and after: defined IDs 58 -> 144; ambiguous 8 -> 22; unresolved references 13 -> 3; known prefixes after: AD 37, R 21, IN 56, F 15, D 8, BA 7.
- Ambiguous before and after, old prefixes: the same 8 (R-010, R-015 to R-021); AD, UC and D: 0 new ambiguous (AD-03 defined by a row and a heading resolves to the heading). The 14 additional ambiguous IDs are all under prefixes that did not link before (BA-01 to BA-07: a list item in the analysis intro plus the `### BA-NN` heading; F-01, F-02, F-04, F-06, F-09, F-10, F-13: two table rows each, a feature row and a summary row whose first cell begins with the ID).

## Verification

Nothing verified after archive. V2 of the brief (a before/after listing of ambiguous and table-defined IDs on a temporary copy of `product/`, 0 new ambiguous IDs) is run in the apply run on a copy outside the repo (pre-answered G3).

## Evidence

- e2e/screenshots/id-references.png: the fixture README with IN-033 linked, SHA-256 and CWE-78 plain, one unresolved R-999 and one ambiguous R-001 (no board; the change adds no new UI)

## For CLAUDE.md

IDs are `[A-Z]{1,5}-\d{2,5}` of a prefix the folder defines 3 times (`assembleIndex`, `DocIndex.prefixes`); a table row's first cell defines an ID only when no heading or list item does (`IdDef.kind` `row`, anchor on the `tr`). `hasId` is only a loose pre-check.

## Requirement mapping

- R-016 table-only IDs link and count in Linked from: spec "ID detection and definitions" (Table row defines an ID), "IDs link to their definition" (Link to a table row).
- R-016 AD-03 row plus heading resolves to the heading: "Heading wins over a row" (asserted in `test/id-index.test.ts` and `test/doc-index.test.ts`).
- R-016 SHA-256 and CWE-78 stay plain: "Prefix below three IDs", "Unknown prefix stays plain".
- R-016 unknown definitions of known prefixes stay unresolved: "Unknown ID".
- R-016 first document under 2 s on 10,000 files: "First document stays fast".

## Cost

- forecast: M · sonnet · $0.93 · 2.4M tok (project n=8)
- actual: $1.34 · 4.8M tok · wave · sonnet×2 · workers 2 · reviewers 0 · calls 55 · end ctx 114k
- variance: +44 % (over)
- category: scope
- reason: The change touched 20 files against 12 planned: the table-row definitions needed the sanitizer, a corpus case and updates to the old tests that used short IDs.
