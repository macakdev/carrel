## 1. Detection and definitions

- [x] 1.1 In `src/core/id-refs.ts`: change `ID` to `[A-Z]{1,5}-\d{2,5}`; add `"row"` to `IdDef.kind`; in `findDefs` (about 47-78) add a `tr_open`-in-`tbody` branch whose first `td` inline begins with an ID (anchor `id-<id>` with the list-item counter, `index` the `tr_open`, `inline` the cell inline). Check: `test/id-refs.test.ts` updated (IDs with 3 digits or more prefixes, a row case, a header row that does not define, `R-1` and `AD-123456` not IDs) passes under `pnpm exec vitest run test/id-refs.test.ts`.
- [x] 1.2 In `src/core/doc-index.ts`: `parseDoc` (about 73-107) keeps all candidates and adds `kind` to `DocInfo.defs`; `scanInline` unchanged. Check: `parseDoc` test in `test/id-refs.test.ts` reports `kind`.

## 2. Folder-wide index

- [x] 2.1 In `assembleIndex` (`src/core/doc-index.ts`, about 130-170): count distinct IDs per prefix, build `DocIndex.prefixes` and `DocIndex.docDefs`, keep heading and item candidates, keep row candidates only for IDs without one, skip references of unknown prefixes. Update the `DocIndex` interface and `src/core/links.ts` `idTargets` (returns `null` for an unknown prefix). Check: `test/doc-index.test.ts` and `test/id-index.test.ts` cover table-only linking and Linked from, AD-03 row plus heading resolving to the heading alone, SHA-256 and CWE-78 plain, an unknown `R-999` of a known prefix unresolved, and prefix counting after a watched patch; existing `R-1`, `R-2` fixtures updated to two-digit IDs and 3 per prefix.
- [x] 2.2 In `src/server/routes/doc.ts` (line 31, `targetIds`): read the effective definitions from `index.docDefs`; `hasId` stays the loose pre-check. Check: `test/linked-from-api.test.ts` and `test/doc-api.test.ts` still pass; add a Linked from case for a table-defined ID.

## 3. Render and sanitizer

- [x] 3.1 In `src/core/render.ts`: `SANITIZE.allowedAttributes` gains `tr: ["id"]` (about 22-38); `RenderEnv.ids` and `renderMarkdown` opts take `(id) => IdTarget[] | null`; rule `id_refs` (about 147-186) leaves a null-resolved token as text and sets `id` on an `item` or `row` token only when the resolver's targets include this document and anchor. Add `test/corpus/tr-id.md` (hostile `tr` with `id` and `onclick`). Check: `test/hostile.test.ts` and `test/render.test.ts` pass, with a render test for a row link and an unknown prefix.

## 4. Fixtures and e2e

- [x] 4.1 Add to `e2e/fixtures/ids/` an Inbox-style table (IN-NNN, at least 3), a Decisions-style table plus headings (AD-NN, AD-03 in a row and a heading) and non-IDs (SHA-256, CWE-78, UTF-8); update `e2e/id-references.spec.ts` (fixed R/AD/UC/D assertions, add row link, Linked from, AD-03 not ambiguous, plain SHA-256). Check: `ship.ui.run` scoped to this spec is green; `e2e/fixtures/` is unchanged by the run (`e2e/global.ts`).

## 5. Verification

- [x] 5.1 V2: copy `product/` to a temporary folder outside the repo (never into the repo, never committed), list ambiguous and table-defined IDs before (base commit) and after, print only the listing; 0 new ambiguous IDs. Record it in `design.md` under Measured values.
- [x] 5.2 Full checks: `pnpm run ci` green, `e2e/scale-10k.spec.ts` unchanged; record the first-document time in `design.md` under Measured values.
