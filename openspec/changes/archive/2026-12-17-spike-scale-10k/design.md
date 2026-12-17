# Design: spike-scale-10k

## Context

See proposal.md (Why). The repo today has only `src/cli/main.ts` and `src/core/version.ts`; no scanner, parser or index exists yet, and no runtime dependency is installed (root `package.json` has only `@types/node`, `typescript`, `vitest`). The earlier spike (`spikes/tab-reuse/`) set the pattern: plain `.mjs` files under `spikes/<name>/`, a `--self-test` mode, a `RESULT.md`, nothing in `src/` and nothing that joins typecheck (`tsconfig.json` includes only `src` and `test`) or Vitest (no `*.test.*` file in the spike). The machine the numbers come from: Apple M4 Max, 14 cores, 36 GB, Node v23.11.0, pnpm 11.21.0.

## Goals / Non-Goals

**Goals:**
- Numbers that `file-tree`, Linked from and search can design against: each stage of the start path on 10,000 files, the time to the first doc readable, search build and query, the one-file update cost, heap.
- Two decisions with the numbers behind them: async Linked from after first paint; eager, lazy or incremental indexes.

**Non-Goals:**
- Optimising the prototype beyond what a first honest implementation gives; if a stage misses its target, RESULT.md names the cause and the cheapest fix to try, it does not build it.
- Cold-disk numbers (purging the page cache needs `sudo purge`, which is denied); run 1 of 5 is reported separately as the closest to cold.

## Decisions

1. **Generator is dependency-free and seeded.** `scripts/gen-fixture.mjs` uses a mulberry32 PRNG (default seed 42) and `node:fs` only. Shape: 10,000 Markdown files (about 5 % `.markdown`) in about 400 folders up to 4 levels deep, sizes skewed (median about 3 KB, 1 % of files 50–200 KB), each with an H1, 2–8 H2/H3, paragraphs, lists, a fenced code block in about half, a table in about a fifth, 0–12 links (about 70 % relative to another generated doc, 10 % of those with `#anchor`, 5 % broken, the rest external `https://` links, which stay unfetched) and ID mentions (`R-001`…`R-120`, `AD-01`…`AD-40`). Content the scan ignores: `.hidden/` (50 `.md`), `node_modules/pkg/` (50 `.md`), `.git/` (a few `.md` and plain files), plus `.txt`, `.json` and `.png` files beside the docs. A marker `.carrel-fixture` in the output root lets `--clean` replace an earlier output and makes the generator refuse a non-empty folder without it. Alternative: copy real docs — rejected, G3 (real data) and not reproducible.
2. **Output in `.cache/fixtures/`, ignored by git.** Default `--out` is `.cache/fixtures/scale-10k` in the repo; `.gitignore` gets `.cache/`. A dot dir is also ignored by carrel's own scan, so serving the repo root never shows it. Alternative: `os.tmpdir()` — outside the repo and gone after a reboot.
3. **The spike has its own `package.json`.** `spikes/scale-10k/package.json` (private, `type: module`) depends on `minisearch` `^7.2.0` and `markdown-it` `^15.1.0`, both on the G2 allowed list, with its own `pnpm-lock.yaml`; its `node_modules/` is already ignored. Alternative: root `devDependencies` — rejected, it would touch the root `package.json` and `pnpm-lock.yaml` that `app-toolchain` changes in the same wave, and the spike is throwaway.
4. **Pipeline in one module, measured in fresh processes.** `spikes/scale-10k/pipeline.mjs` holds the stages (`scan`, `parseDoc`, `parseAll`, `buildLinkIndex`, `buildSearch`, `updateOne`, `firstDoc`); `spikes/scale-10k/bench.mjs` spawns `node --expose-gc bench.mjs --run-once <folder>` 5 times, each printing one JSON line, and prints the median (and run 1) per metric. A fresh process per run includes module load and a cold JIT, like a real `carrel` start.
   - scan: recursive `fs.promises.readdir(..., { withFileTypes: true })`, skipping dot dirs, `node_modules` and `.git`, keeping `.md`/`.markdown`, folders first then by name (`localeCompare` with `numeric`).
   - parse: read every file (bounded concurrency, 64) and run `markdown-it` `parse()` (tokens, no render): title (first H1, else file name), headings with slugs, links (relative `href` resolved against the doc's folder, anchor split off), ID mentions (`/\b(?:R|AD)-\d+\b/`), plain text for search.
   - link index: outgoing map doc → targets and incoming map target → sources (Linked from); broken links counted.
   - first doc readable: process start → scan done → first doc in tree order read and rendered with `md.render`, without waiting for the rest. Measured separately from the full scan + parse + link index.
   - search: MiniSearch with fields `title`, `headings`, `text`, stored `title` and `path`, `addAll`; queries: a fixed list of 20 (single terms, two terms, prefix, fuzzy 0.2, an ID such as `AD-05`), median and max per run.
   - one-file update: change one doc in memory (new link, new heading), re-parse it, replace its outgoing entries in the link index and `discard` + `add` it in MiniSearch.
   - heap: `global.gc()` then `process.memoryUsage().heapUsed` before and after the indexes exist; also `JSON.stringify(miniSearch).length` as the size of a serialised index.
5. **Read-only check in the orchestrator.** `bench.mjs` records path, size, mtime and sha256 of every file under the folder before the 5 runs and compares after; any difference fails the run. Outside the measured time.
6. **Benchmark runs exclusive.** The 10,000-file benchmark goes through `ship-check.sh` as `bench!=node spikes/scale-10k/bench.mjs .cache/fixtures/scale-10k`, so no other worker's suite runs beside it and skews the numbers. Self-test and generator runs are light and go through `ship-lock.sh run --shared`.
7. **Self-test in the repo's `.cache/`.** `--self-test` generates 300 files with a fixed seed into `.cache/fixtures/self-test-<pid>`, checks the counts, skip and sort rules, the incoming links of one known doc, one search hit and the read-only snapshot, prints `pass: <check>` lines and removes the folder.

## Risks / Trade-offs

- [Warm page cache makes runs 2–5 faster than a real first start] → run 1 reported separately; RESULT.md says the numbers are warm-cache.
- [A synthetic fixture can be kinder than real docs (fewer large tables, fewer links)] → the size and link distribution is printed by the generator and written into RESULT.md; the owner's real-folder check stays in Verifications.
- [One machine (M4 Max) is fast] → RESULT.md gives the margin to each target, not only within/over, so a slower machine can be judged.
- [Scan + parse + link index over 2 s] → RESULT.md names the slowest stage and the next thing to try (worker threads, read concurrency, skipping `markdown-it` for link extraction), and the Linked from decision says async.

## Migration Plan

None: throwaway prototype; deleting `spikes/scale-10k/` and `scripts/gen-fixture.mjs` removes it. `scripts/gen-fixture.mjs` stays for `file-tree`'s 2 s test.

## Agent decisions

- Spike-local `package.json` for `minisearch` and `markdown-it` instead of the root one (Decision 3); alternative was root devDependencies, which would conflict with `app-toolchain` in the same wave.
- Fixture output under `.cache/fixtures/` with `.cache/` in `.gitignore` (Decision 2); alternative `os.tmpdir()`.
- Measurement = median of 5 fresh processes with a warm page cache, run 1 reported separately (Decision 4, Non-Goals); cold cache needs `sudo purge`, which is denied.
- The 10,000-file benchmark runs as an exclusive `bench!=` step (Decision 6); alternative a shared slot, which can share CPU with another worker's suite.
- A hand-written index is not built; RESULT.md compares MiniSearch with the targets and recommends one only if MiniSearch misses them (AD-07 allows it, the brief asks only for MiniSearch).
- Apply run: the generated files have a median of 4.0 KB (p99 64 KB, 51.5 MB in all), not the "about 3 KB" of Decision 1: each of the 2–8 sections gets at least one paragraph, which sets a floor. Kept, because larger files make the numbers conservative; alternative was shorter paragraphs to hit 3 KB exactly.
- Apply run: the `--self-test` checks live in `spikes/scale-10k/self-test.mjs`, loaded by `bench.mjs --self-test`, so each file stays small; alternative was one longer `bench.mjs`.
- Apply run: the link index also keeps an ID map (`R-NNN`/`AD-NN` → docs that mention it), because Linked from on a real `product/` folder is expected to show ID mentions (Verifications); it is timed inside "link index". Alternative: links only.
- Apply run: the fixture's vocabulary is small (about 130 words), so most queries match most docs; query times are a worst case for scoring, not a typical one. RESULT.md says so.

## Measured values

From the exclusive `bench!=` step (log `bench.log` in the pack; verdict pass, fixture unchanged: 10,230 files, sizes, mtimes and sha256 identical). Apple M4 Max, 14 cores, 36 GB, Node v23.11.0, warm page cache, median of 5 fresh processes (run 1 in brackets).

Fixture (`node scripts/gen-fixture.mjs`, seed 42): 10,000 Markdown files in 400 folders, 51.5 MB, file bytes median 4,002, p90 5,854, p99 64,394, max 199,516; 59,483 links (41,581 internal, 2,921 broken, 14,981 external); 229 entries the scan ignores.

| Metric | Median | Run 1 | Target |
| --- | --- | --- | --- |
| scan | 31.54 ms | 31.54 ms | – |
| parse (read + markdown-it) | 880.54 ms | 858.8 ms | – |
| of which parse CPU | 705.6 ms | 686.94 ms | – |
| link index | 20.02 ms | 20.02 ms | – |
| scan + parse + link index | 932.36 ms | 910.36 ms | 2 s: within, 1,068 ms margin |
| first doc readable (since process start) | 68.84 ms | 67.46 ms | 2 s: within, 1,931 ms margin |
| link index complete (since process start) | 970.34 ms | 946.28 ms | 2 s: within, 1,030 ms margin |
| search build (MiniSearch addAll) | 2,374.07 ms | 2,379.15 ms | – (not on the start path) |
| search query median / max | 6 / 11.5 ms | 6 / 10.78 ms | 300 ms: within, 288.5 ms margin on max |
| one-file update | 0.78 ms | 0.76 ms | – |
| heap held by docs + indexes | 205.22 MB | 205.23 MB | – |
| serialised search index | 14.52 MB | 14.52 MB | – |

## Verification

## For CLAUDE.md

- `node scripts/gen-fixture.mjs` writes a seeded 10,000-file Markdown fixture to `.cache/fixtures/scale-10k` (gitignored); `--files`, `--seed`, `--out`, `--clean`.
- Spikes keep their own `package.json` under `spikes/<name>/`; run `pnpm install` there.

## Requirement mapping

| Criterion | Requirement (specs/scale-10k-spike) |
| --- | --- |
| R-003 Spike: scan, parse, link index and search build times on a generated 10,000-file folder are recorded. | Fixture generator writes a realistic Markdown folder; Fixture generator is deterministic and safe; Benchmark measures the start path; Benchmark measures search and updates; Benchmark is repeatable and read-only; Results and decisions are recorded (Numbers against targets) |
| R-007 Spike: the decision whether Linked from may appear after first paint is recorded. | Results and decisions are recorded (Linked from decision) |
| Done when: RESULT.md gives timings for scan, parse, link index and search build/query on 10,000 files and a decision on async Linked from. | Results and decisions are recorded (Numbers against targets, Linked from decision) |

R-003's other criteria (listing, URL and Back, the 2 s start of the real app) are owned by `file-tree` and not touched here.

## Cost

- forecast: S (spike) · opus · $4.80 · 11.5M tok (priors)
- actual: $4.00 · 7.6M tok · wave · opus×2 · workers 2 · reviewers 0 · calls 87 · end ctx 123k
- variance: -17 % (ok)
- category: –
- reason: –
