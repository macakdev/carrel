# Proposal: spike-scale-10k

## Why

R-003 promises that on a generated 10,000-file folder scan + parse + link index is complete and the first doc readable in under 2 s, and the product later wants search answers in 300 ms. AD-05 keeps all of that in memory and AD-07 picks in-memory MiniSearch, but the cost of 10,000 files has no number yet. This spike records scan, parse, link index and search build/query times on a generated 10,000-file folder (R-003 spike criterion) and decides whether Linked from may appear after first paint (R-007 spike criterion) and whether the index has to be lazy or incremental, so `file-tree` and the later Linked from and search work build on numbers, not guesses.

## What Changes

- `scripts/gen-fixture.mjs`: a deterministic (seeded) generator of a 10,000-file Markdown folder with nested folders, realistic sizes, headings, code blocks, tables, relative links between docs (some with anchors, some broken) and IDs such as `R-003` and `AD-05`; it also writes skipped content (a dot dir, `node_modules`, `.git`, non-Markdown files). Output goes outside git (default `.cache/fixtures/scale-10k/`, ignored by `.gitignore`).
- A throwaway benchmark prototype under `spikes/scale-10k/`, run with `node`: scan (walk with the R-003 skip and sort rules), parse (markdown-it tokens: title, headings, links), link index (outgoing and incoming "Linked from" maps), MiniSearch index build and queries, the time to the first doc readable, and the cost of updating one changed file. Each measurement is the median of 5 fresh processes.
- A `--self-test` mode on a small generated fixture so V1 holds quickly and the counts are checked.
- `spikes/scale-10k/RESULT.md`: the machine, the timings on 10,000 files against the 2 s start and 300 ms search targets, memory, and the decisions on async Linked from and on a lazy or incremental index.

## Out of scope

- No production modules in `src/`.
- No search UI or API.
- No CI wiring (the spike is not part of `pnpm run ci`).

## Capabilities

### New Capabilities

- `scale-10k-spike`: the recorded cost of scanning, parsing, link-indexing and search-indexing a 10,000-file Markdown folder, and the decisions the `file-tree`, Linked from and search work build on.

### Modified Capabilities

(none)

## Impact

- Requirements: R-003 (spike criterion: scan, parse, link index and search build times on a generated 10,000-file folder are recorded); R-007 (spike criterion: the decision whether Linked from may appear after first paint is recorded). The R-003 criteria owned by `file-tree` stay with that change.
- Decisions: AD-05 (state in memory only; the spike measures the memory it takes), AD-07 (MiniSearch in memory; the spike confirms it or names a smaller index).
- Boards: no board.
- Code: new `scripts/gen-fixture.mjs`, new `spikes/scale-10k/` (prototype, its own `package.json` and lockfile for `minisearch` and `markdown-it`, RESULT.md), one `.gitignore` line. `src/`, `test/` and the root `package.json` untouched; nothing joins typecheck, Vitest or the build.
- Dependencies: `minisearch` and `markdown-it` (both on the G2 allowed list), only in the spike's own `package.json`.
- Verification: V1 (the generator and the benchmark run with node and print timings); V2 (RESULT.md numbers against 2 s start and 300 ms search).
