# Tasks

## 1. Core and API

- [x] 1.1 `src/core/backlinks.ts`: `contextOf` returning `{ before, text, after }` for a link or an ID reference to the target. Check: `test/backlinks.test.ts` covers link, link with anchor, ID reference, no match, cut with ellipsis, hostile text kept as text.
- [x] 1.2 `src/server/routes/doc.ts`: `linkedFrom` (tree order, cap 50, `linkedFromTotal`), `linked=0`, `linked=only`. Check: `test/linked-from-api.test.ts` covers A1/A2 → B, ID reference, none, self link, broken link, the three modes.

## 2. UI

- [x] 2.1 `src/ui/LinkedFrom.tsx` and `doc.css`: section per board (label, bold title, muted `path · “context”` with the reference text emphasised), "No other doc links here" when empty, in-place navigation on click. Check: `pnpm run check` and the e2e below.
- [x] 2.2 `src/ui/Doc.tsx`: fetch with `linked=0`, then `linked=only`; render the section after the article; nothing while loading or on failure. Check: e2e "document visible before the list" with the second request held back.

## 3. Fixtures and e2e

- [x] 3.1 `e2e/fixtures/linked/` (A1, A2, B, a lonely doc, a hostile-context doc) and `e2e/linked-from.spec.ts`: list with context, empty text, click opens A1, first paint before the list, hostile context inert, screenshot `e2e/screenshots/linked-from.png`. Check: `pnpm exec playwright test e2e/linked-from.spec.ts` under a slot.
- [x] 3.2 Copy `product/` to `e2e/fixtures/real-product/` and assert at least 10 documents have an entry whose path is not `00-Map.md`. Check: the same spec; `e2e/global.ts` confirms the fixtures are untouched.
- [x] 3.3 Measure first-paint request time with and without the index on the 10,000-file fixture and record it under Measured values. Check: numbers in `design.md`.

## 4. Whole change

- [x] 4.1 `pnpm run ci` green; screenshot compared with Doc.LinkedFrom and recorded under Evidence in `design.md`.
