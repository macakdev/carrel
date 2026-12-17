# scale-10k-spike Specification

## Purpose

Records what scanning, parsing, link-indexing and search-indexing a generated 10,000-file Markdown folder costs in memory and time, and the decisions on async Linked from and a lazy or incremental index that later changes build on.

## Requirements

### Requirement: Fixture generator writes a realistic Markdown folder

`node scripts/gen-fixture.mjs` SHALL write 10,000 `.md`/`.markdown` files (count configurable with `--files`) in nested folders, with headings, lists, code blocks, tables, relative links between docs (some with `#anchor`, some broken) and IDs such as `R-003` and `AD-05`. It SHALL also write content the scan must skip: a dot dir, a `node_modules` dir, a `.git` dir and non-Markdown files.

#### Scenario: Generator writes 10,000 Markdown files
- **WHEN** `node scripts/gen-fixture.mjs` runs with no arguments in the repo
- **THEN** it prints the output folder, the Markdown file count 10,000, the total size and the link counts

### Requirement: Fixture generator is deterministic and safe

The same `--seed` and `--files` SHALL give byte-identical output. The default output folder SHALL be ignored by git. The generator SHALL refuse a non-empty output folder it did not write, and SHALL make no network call.

#### Scenario: Same seed, same bytes
- **WHEN** the generator runs twice with the same `--seed` and `--files` into two folders
- **THEN** both folders hold the same files with the same content hashes

#### Scenario: Output stays out of git
- **WHEN** the generator has written its default output
- **THEN** `git status` shows no new file from it

#### Scenario: Foreign folder is refused
- **WHEN** `--out` names a non-empty folder without the generator's marker file
- **THEN** the generator writes nothing, prints why and exits non-zero

### Requirement: Benchmark measures the start path

`node spikes/scale-10k/bench.mjs <folder>` SHALL measure the time to scan (R-003 skip and sort rules), to parse every Markdown file (title, headings, links, IDs), to build the outgoing and incoming link index (Linked from), their sum, and the time to the first doc readable without waiting for the rest. It SHALL print the counts it found (files, links, broken links).

#### Scenario: Start path timings
- **WHEN** `node spikes/scale-10k/bench.mjs .cache/fixtures/scale-10k` runs after the generator
- **THEN** it prints the file count 10,000 and, in milliseconds, scan, parse, link index, scan + parse + link index and first doc readable

#### Scenario: Skipped content is not counted
- **WHEN** the benchmark scans a generated fixture
- **THEN** no file under the dot dir, `node_modules` or `.git` and no non-Markdown file is in the scanned list, and folders come before files, each sorted by name

### Requirement: Benchmark measures search and updates

The benchmark SHALL measure the search index build time, the median and maximum query time over a fixed query set, the time to update one changed file in the link and search index, and the heap the indexes hold.

#### Scenario: Search and update timings
- **WHEN** the benchmark runs on the 10,000-file fixture
- **THEN** it prints search build, search query median and max, and one-file update in milliseconds, and the heap in MB

### Requirement: Benchmark is repeatable and read-only

Each reported figure SHALL be the median of 5 runs, each in a fresh process, with the first run also shown. The benchmark SHALL only read the folder and SHALL fail when any file's content or mtime changed during the runs.

#### Scenario: Median of 5 fresh runs
- **WHEN** the benchmark runs in its default mode
- **THEN** it starts 5 child processes and prints run 1 and the median of the 5 for every metric

#### Scenario: Fixture left untouched
- **WHEN** the benchmark has run against a generated fixture
- **THEN** it prints that the fixture's file hashes and mtimes are unchanged

#### Scenario: Self-test passes with node alone
- **WHEN** `node spikes/scale-10k/bench.mjs --self-test` runs after the spike's dependencies are installed
- **THEN** it generates a small fixture, checks the counts, the skip and sort rules, the incoming links of a known doc, a search hit and the read-only snapshot, prints a pass line per check, removes the small fixture and exits 0

### Requirement: Results and decisions are recorded

`spikes/scale-10k/RESULT.md` SHALL give the machine, the Node version, the fixture parameters, the timings and heap on 10,000 files against the 2 s start and 300 ms search targets, the decisions on async Linked from, on a lazy or incremental index and on keeping MiniSearch (AD-07), and the commands that reproduce the numbers.

#### Scenario: Done when RESULT.md is complete
- **WHEN** the spike is done
- **THEN** `spikes/scale-10k/RESULT.md` gives timings for scan, parse, link index and search build and query on 10,000 files and a decision on async Linked from

#### Scenario: Numbers against targets
- **WHEN** a reader opens `spikes/scale-10k/RESULT.md`
- **THEN** each timing is marked as within or over the 2 s or 300 ms target it belongs to, with the margin

#### Scenario: Linked from decision
- **WHEN** a reader opens the decisions section of `spikes/scale-10k/RESULT.md`
- **THEN** it says whether Linked from may appear after first paint, with the measured time to the first doc and to the complete link index behind it

#### Scenario: Index strategy decision
- **WHEN** a reader opens the decisions section of `spikes/scale-10k/RESULT.md`
- **THEN** it says whether the link and search indexes are built eagerly, lazily or incrementally, how one changed file is handled, and whether MiniSearch stays
