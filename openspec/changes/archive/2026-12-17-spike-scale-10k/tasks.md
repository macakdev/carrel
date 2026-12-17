# Tasks

Before the first task: the worktree has no `node_modules`; run `pnpm install --frozen-lockfile` at the worktree root so `pnpm run check` (the per-task check, `ship.ci_task`) can run. It must not change `package.json` or `pnpm-lock.yaml`.

## 1. Setup

- [x] 1.1 Add the line `.cache/` to `.gitignore` (append after `test-results/`, the last line, line 37); verify `git -C <worktree> check-ignore -q .cache/fixtures/x` exits 0 and `pnpm run check` is green.
- [x] 1.2 Create `spikes/scale-10k/package.json` (`"private": true`, `"type": "module"`, dependencies `minisearch` `^7.2.0` and `markdown-it` `^15.1.0`, no scripts that `pnpm run ci` would pick up) and run `pnpm install` inside `spikes/scale-10k/` so it writes its own `spikes/scale-10k/pnpm-lock.yaml`; verify `cd spikes/scale-10k && node -e "await import('minisearch'); await import('markdown-it')"` exits 0, `git status` shows no change to the root `package.json` or `pnpm-lock.yaml`, and `spikes/scale-10k/node_modules` is ignored.

## 2. Fixture generator

- [x] 2.1 Write `scripts/gen-fixture.mjs` (new; design Decision 1–2): flags `--out` (default `.cache/fixtures/scale-10k`, resolved against the repo root found from the script's location), `--files` (default 10000), `--seed` (default 42), `--clean`; mulberry32 PRNG; folder tree, file sizes, headings, lists, code blocks, tables, links (relative, `#anchor`, broken, external), `R-NNN`/`AD-NN` mentions; content the scan ignores (`.hidden/`, `node_modules/pkg/`, `.git/`, `.txt`/`.json`/`.png`); marker `.carrel-fixture`; refuse a non-empty folder without the marker (exit 1, nothing written); print the output folder, Markdown file count, total bytes, link count and broken-link count. Keep it under ~300 lines (write in parts). Verify: `node scripts/gen-fixture.mjs` prints 10000 files and `git status --short` shows nothing from `.cache/`; `node scripts/gen-fixture.mjs --files 500 --out .cache/fixtures/a` and the same into `.cache/fixtures/b` give identical `cd <dir> && find . -type f | sort | xargs shasum` lists; `node scripts/gen-fixture.mjs --out spikes/tab-reuse` exits non-zero and `git status` shows `spikes/tab-reuse` unchanged.

## 3. Benchmark prototype

- [x] 3.1 Write `spikes/scale-10k/pipeline.mjs` (new; design Decision 4): exports `scan(root)`, `parseDoc(md, relPath, source)`, `parseAll(root, files)`, `buildLinkIndex(docs)`, `buildSearch(docs)`, `updateOne(state, relPath, source)`, `firstDoc(root, files)` and the 20-query list; markdown-it `parse()` for tokens, `render()` only in `firstDoc`. Verify with `node -e` on `.cache/fixtures/a` (500 files): file count matches the generator's, no path contains `/.`, `node_modules` or `.git/`, folders before files.
- [x] 3.2 Write `spikes/scale-10k/bench.mjs` (new; design Decision 4–5): `--run-once <folder>` does one measured run in this process and prints one JSON line (scanMs, parseMs, linkIndexMs, startMs = scan + parse + link index, firstDocMs, searchBuildMs, queryMedianMs, queryMaxMs, updateOneMs, heapMB, searchIndexBytes, counts); the default mode snapshots the folder (path, size, mtime, sha256), spawns `process.execPath --expose-gc bench.mjs --run-once <folder>` 5 times, prints run 1 and the median per metric, then compares the snapshot and exits 1 on any difference. Verify: `node spikes/scale-10k/bench.mjs .cache/fixtures/a` (under `ship-lock.sh run --shared`) prints every metric and "fixture unchanged".
- [x] 3.3 Add `--self-test` to `spikes/scale-10k/bench.mjs` (design Decision 7; the checks live in `spikes/scale-10k/self-test.mjs`, which `bench.mjs --self-test` loads): generate 300 files (seed 7) into `.cache/fixtures/self-test-<pid>` by spawning `scripts/gen-fixture.mjs`, check counts, skip and sort rules, the incoming links of one known doc (pick a target the generator links to and check against a brute-force grep of the sources), one search hit for a term known to be in a title, the read-only snapshot; print `pass: <check>` per check, remove the folder, exit 0 (1 on any fail). Verify: `node spikes/scale-10k/bench.mjs --self-test` exits 0 and `.cache/fixtures/` holds no `self-test-*` folder afterwards.

## 4. Measurement and result

- [x] 4.1 Run the 10,000-file benchmark exclusive: `node scripts/gen-fixture.mjs --clean` (shared slot), then `"<plugin>/scripts/ship-check.sh" --logs "<pack>/logs" "bench!=node spikes/scale-10k/bench.mjs .cache/fixtures/scale-10k"`; copy the medians, run 1, heap and the generator's counts into `## Measured values` in `design.md`. Verify: the step's verdict is green and "fixture unchanged" is printed.
- [x] 4.2 Write `spikes/scale-10k/RESULT.md`: machine and Node version, fixture parameters and counts, a table (stage, median ms, run 1 ms, target, within/over and margin) for scan, parse, link index, scan + parse + link index, first doc readable (2 s), search build, search query (300 ms), one-file update, heap and serialised index size; decisions: Linked from after first paint (yes/no with the first-doc vs complete-index numbers), eager/lazy/incremental for the link and the search index and how one changed file is handled (live-reload), MiniSearch stays or not (AD-07); the reproduce commands (`pnpm install` in `spikes/scale-10k`, the generator, the benchmark, `--self-test`). Verify: every number in RESULT.md matches the bench log in `<pack>/logs`, and each scenario of "Results and decisions are recorded" in `specs/scale-10k-spike/spec.md` is answered.

## 5. Integration check

- [x] 5.1 Run the full checks `"<plugin>/scripts/ship-check.sh" --logs "<pack>/logs" "ci=pnpm run ci"` and `node spikes/scale-10k/bench.mjs --self-test`; verify both green and `git -C <worktree> diff --stat main...HEAD` lists nothing under `src/`, `test/`, `product/`, no `CLAUDE.md`, no root `package.json` or `pnpm-lock.yaml`.

## Workflow follow-up

- The integrator reviews and archives; the owner's real-folder check (Verifications) stays after archive.
