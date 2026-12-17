# Spike: scale to 10,000 files

R-003 (spike criterion: scan, parse, link index and search build times on a generated 10,000-file folder are recorded), R-007 (spike criterion: whether Linked from may appear after first paint). AD-05 (state in memory), AD-07 (MiniSearch in memory).

## Answer in short

- Scan + parse + link index of 10,000 files: **932 ms** (median), within the 2 s start target with 1,068 ms to spare. The first doc is readable **69 ms** after process start.
- **Linked from may appear after first paint: yes.** The first doc needs 69 ms, the complete link index 970 ms; waiting for it would cost the first paint about 900 ms for nothing on screen.
- Search query: **6 ms median, 11.5 ms max**, within 300 ms by a wide margin. Search build is the expensive part: **2,374 ms**, so it is built in the background after the link index, never on the start path.
- One changed file costs **0.78 ms** to re-index (links and search): indexes are built eagerly once and updated **incrementally** per file.
- **MiniSearch stays** (AD-07): no hand-written index is needed for query speed; the build cost is handled by building it off the start path.

## Machine and method

- Apple M4 Max, 14 cores, 36 GB, macOS (darwin 27.0.0), Node v23.11.0.
- Each figure is the median of 5 runs, each in a fresh `node --expose-gc` process (boot and module load included where marked "since process start"); run 1 is shown as the closest to a cold start. The page cache was warm (purging it needs `sudo purge`, which is not allowed here), so a true first start after boot is slower.
- Run exclusive (`ship-check.sh` `bench!=` step), so no other suite shared the CPU.
- The benchmark only reads: before and after the 5 runs it compared size, mtime and sha256 of every file under the fixture (10,230 files, dot dirs included): unchanged.

## Fixture

`node scripts/gen-fixture.mjs` (seed 42, no network, output `.cache/fixtures/scale-10k`, gitignored):

| | |
| --- | --- |
| Markdown files | 10,000 (about 5 % `.markdown`) |
| Folders | 400, up to 4 levels deep |
| Total size | 51.5 MB (53,955,860 bytes) |
| File size | median 4,002 B, p90 5,854 B, p99 64,394 B, max 199,516 B |
| Content | H1, 2–8 H2/H3, paragraphs, lists, a code block in about half, a table in about a fifth, `R-NNN`/`AD-NN` mentions |
| Links | 59,483: 41,581 internal (10 % with `#anchor`), 2,921 broken, 14,981 external |
| Skipped content | 229 entries: `.hidden/`, `node_modules/` (also nested), `.git/`, a nested dot dir, `.txt`/`.json`/`.png` beside docs |

The scan found exactly the 10,000 docs; the link index found 41,581 internal links to 9,855 distinct targets, 2,921 broken, and 160 distinct IDs, matching the generator.

## Timings on 10,000 files

| Stage | Median | Run 1 | Target | Within / over, margin |
| --- | --- | --- | --- | --- |
| scan (walk, skip rules, sort) | 31.54 ms | 31.54 ms | part of 2 s | – |
| parse (read + markdown-it `parse`) | 880.54 ms | 858.8 ms | part of 2 s | – |
| of which parse CPU (sum over files) | 705.6 ms | 686.94 ms | – | – |
| link index (outgoing, incoming, IDs) | 20.02 ms | 20.02 ms | part of 2 s | – |
| **scan + parse + link index** | **932.36 ms** | 910.36 ms | 2 s | within, 1,068 ms |
| node boot + module load | 33.11 ms | 30.95 ms | – | – |
| first doc read + render | 3.66 ms | 3.81 ms | – | – |
| **first doc readable, since process start** | **68.84 ms** | 67.46 ms | 2 s | within, 1,931 ms |
| link index complete, since process start | 970.34 ms | 946.28 ms | 2 s | within, 1,030 ms |
| search build (MiniSearch `addAll`) | 2,374.07 ms | 2,379.15 ms | not on the start path | – |
| **search query, median of 20** | **6 ms** | 6 ms | 300 ms | within, 294 ms |
| **search query, max of 20** | **11.5 ms** | 10.78 ms | 300 ms | within, 288.5 ms |
| one-file update (read + links + search) | 0.78 ms | 0.76 ms | – | – |
| heap held by docs + indexes | 205.22 MB | 205.23 MB | – | – |
| rss | 400.55 MB | 391 MB | – | – |
| serialised search index (`JSON.stringify`) | 14.52 MB | 14.52 MB | – | – |

The query set (`QUERIES` in `pipeline.mjs`): single terms, two terms (OR and AND), prefix, fuzzy 0.2, the IDs `AD-05` and `R-003`, and a miss. The fixture's vocabulary is small (about 130 words), so most queries match most of the 10,000 docs (185,444 hits over 20 queries): the query times are a worst case for scoring, real docs give smaller result sets.

### What the margin means on a slower machine

Parse is about 94 % of the start path and mostly single-threaded CPU. The start path stays under 2 s on a machine up to about 2× slower than an M4 Max per core. If `file-tree`'s 2 s test misses on CI or an older laptop, the cheapest things to try, in order: parse in 2–4 `worker_threads`; extract links and headings without building full markdown-it tokens (a line scanner for headings and `](`); read with higher concurrency. None of them were needed here.

## Decisions

### Linked from after first paint: yes

The first doc is readable 68.84 ms after process start; the complete link index is ready at 970.34 ms. Serve the tree and the first doc as soon as the scan is done (31.54 ms) and the first doc is rendered, and fill Linked from when the link index is complete, about 0.9 s later. The panel shows a short "indexing" state until then. Waiting would multiply the time to first paint by about 14 and still fit the 2 s target only with a 1 s margin; showing it later costs nothing the reader needs in the first second. The ID mentions (`R-NNN`, `AD-NN` → docs) come from the same pass and appear at the same time.

### Index strategy: eager, off the start path, then incremental

- **Link index:** built eagerly in the same pass as the parse (20 ms on top of it), complete at about 1 s. Not lazy: Linked from of any doc needs every other doc parsed, so a lazy index would cost the full parse on the first click.
- **Search index:** built eagerly but in the background after the link index, never before the first paint. `addAll` on 10,000 docs blocks the thread for 2.4 s, so the real server keeps it off the thread that serves requests: use MiniSearch's `addAllAsync` with a chunk size (so requests interleave) or a worker thread. A search that arrives before the index is ready waits for it (at most about 3.3 s after start on this machine) or says "indexing".
- **One changed file (live-reload):** re-read and re-parse only that file, swap its outgoing links in the incoming map, update its ID mentions, and `discard` + `add` it in MiniSearch: 0.78 ms. No full rebuild on change. MiniSearch's discarded entries are cleaned by its own auto-vacuum.
- **Memory (AD-05):** 205 MB of heap for 10,000 docs, most of it the plain text kept per doc for search. The real server should keep only the title, headings and links per doc after the search index is built and drop the text (the search index itself is about 15 MB serialised). Still within reason for an in-memory design; no cache or database is needed.

### MiniSearch stays (AD-07)

The slowest query is 26× under the 300 ms target even on the worst-case vocabulary, and a one-file update is under 1 ms. The only cost is the 2.4 s build, which the background build takes off the start path. A smaller hand-written index (allowed by AD-07) would only pay off if the build itself had to be faster; nothing in the targets asks for that. If it ever must be, the first thing to try is not indexing code blocks and capping indexed text per doc, before replacing MiniSearch.

## Reproduce

```bash
cd spikes/scale-10k && pnpm install && cd ../..        # minisearch, markdown-it (spike-local)
node scripts/gen-fixture.mjs --clean                    # 10,000 files into .cache/fixtures/scale-10k
node spikes/scale-10k/bench.mjs .cache/fixtures/scale-10k   # 5 fresh runs, run 1 + median, read-only check
node spikes/scale-10k/bench.mjs --self-test             # 300-file fixture, pass/fail checks, cleans up
```

Generator flags: `--files <n>`, `--seed <n>`, `--out <dir>`, `--clean`. It refuses a non-empty folder without its `.carrel-fixture` marker. On a shared machine run the benchmark exclusive (`ship-check.sh ... "bench!=node spikes/scale-10k/bench.mjs .cache/fixtures/scale-10k"`).
