# tab-reuse-spike Specification

## Purpose

Records, per browser on macOS, whether a repeat run of carrel for the same folder can raise the already open tab, and the wording and mechanism the tab-reuse change should build on.

## Requirements

### Requirement: Prototype reuses a connected page on a repeat run

A repeat run of the spike prototype for the same root with at least one page connected over SSE and the default `focus` attempt SHALL send a `focus` event to the connected pages, print "already open", make zero opener calls and exit 0. The `osascript` attempt SHALL also make zero opener calls; the `name` attempt makes exactly one (the trampoline). A run with no page connected SHALL make exactly one opener call.

#### Scenario: Repeat run with a connected page
- **WHEN** the prototype's self-test starts a server for a root, connects one SSE client and performs a second run for the same root
- **THEN** the client receives a `focus` event, the second run prints "already open", logs zero opener calls and reports exit code 0

#### Scenario: Run with no connected page
- **WHEN** the self-test performs a run for a root whose server has no SSE client connected
- **THEN** the run logs exactly one opener call

#### Scenario: Self-test passes with node alone
- **WHEN** `node spikes/tab-reuse/carrel-spike.mjs --self-test` runs in the repo
- **THEN** it prints a pass line for each scenario and exits 0

### Requirement: Prototype stays local and dependency-free

The spike prototype SHALL run with `node` alone and no added dependency, SHALL listen only on 127.0.0.1, SHALL make no network call beyond 127.0.0.1, SHALL load no external asset in its pages and SHALL write nothing into the root folder.

#### Scenario: Pages load nothing external
- **WHEN** the prototype serves its page and trampoline
- **THEN** every URL they reference is a relative path on the same 127.0.0.1 server

#### Scenario: Root folder is left untouched
- **WHEN** the self-test has run against `spikes/tab-reuse` as its root
- **THEN** `git status` shows no new or changed file under that folder caused by the run

### Requirement: Per-browser results are recorded

`spikes/tab-reuse/RESULT.md` SHALL hold a table with one row per browser (Chrome, Safari, Arc on macOS) and one column per attempt (SSE focus event with `window.focus()`, `window.name`, `osascript`), each cell one of raise, update only or nothing, with a note on what was observed and how the cell was established. It SHALL give the exact commands the owner runs to confirm the table in each browser.

#### Scenario: Table covers every browser and attempt
- **WHEN** a reader opens `spikes/tab-reuse/RESULT.md`
- **THEN** it finds a row for Chrome, Safari and Arc, each with a result for the focus event, `window.name` and `osascript` attempts, every result being raise, update only or nothing

#### Scenario: Owner can confirm the table
- **WHEN** the owner follows the run instructions in `RESULT.md` for one browser
- **THEN** the prototype opens a page in that browser, a repeat run tries the named attempt, and the page shows what happened so the owner can confirm or correct that cell

### Requirement: Recommendation for the tab-reuse change

`spikes/tab-reuse/RESULT.md` SHALL recommend the mechanism the `tab-reuse` change uses (which attempts to keep, in which order, and which to drop) and the exact wording the CLI prints on a repeat run, consistent with AD-08 and with the R-002 criteria owned by `tab-reuse`.

#### Scenario: Recommendation is written down
- **WHEN** a reader opens the recommendation section of `spikes/tab-reuse/RESULT.md`
- **THEN** it names the mechanism, the fallback order and the printed wording, and says which promise the CLI must not make (raising the tab) where the table shows it does not hold
