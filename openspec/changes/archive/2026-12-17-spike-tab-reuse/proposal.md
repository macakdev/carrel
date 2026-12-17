# Proposal: spike-tab-reuse

## Why

R-002 asks that a repeat run for the same folder does not open a second tab when a page is already connected. AD-08 settles the mechanism (a per-root server plus an SSE focus event), but browsers cannot raise a tab from a CLI, so it is unknown on macOS whether a repeat run can bring the existing tab to the front in Chrome, Safari and Arc, or only update it. This spike answers that before the `tab-reuse` change builds R-002, so its wording and mechanism rest on recorded results instead of guesses.

## What Changes

- A throwaway prototype under `spikes/tab-reuse/`, run with plain `node` (no dependency): a per-root local server on 127.0.0.1 that serves one page connected over SSE; a repeat run for the same root finds the running server, sends a `focus` event and opens nothing; a run with no connected page calls the opener once.
- Three raise attempts the prototype can run per browser: the SSE focus event with `window.focus()`, a `window.name` trampoline, and an `osascript` fallback for Chrome, Safari and Arc.
- A self-test mode (`--self-test`) that runs both runs in-process with a stubbed opener, so V1 holds without a browser.
- `spikes/tab-reuse/RESULT.md`: per browser (Chrome, Safari, Arc) what each attempt achieves (raise, update only, nothing), the run instructions for the owner's V3 check, and the recommended wording and mechanism for the `tab-reuse` change.

## Out of scope

- No production code in `src/`.
- No change to `package.json` scripts (and no new dependency).
- No real implementation of R-002; the three R-002 criteria owned by `tab-reuse` stay with that change.

## Capabilities

### New Capabilities

- `tab-reuse-spike`: the recorded answer, per browser on macOS, to whether a repeat run can raise the existing tab, and the recommendation the `tab-reuse` change builds on.

### Modified Capabilities

(none)

## Impact

- Requirements: R-002 (the two spike criteria: per-browser results recorded; recommended wording and mechanism written down).
- Decisions: AD-08 (per-root server and an SSE focus event); the spike only settles raising the tab.
- Boards: no board.
- Code: new files under `spikes/tab-reuse/` only; `src/`, `test/`, `package.json` untouched. Not part of typecheck, Vitest or the build (`tsconfig.json` includes only `src` and `test`; the prototype has no `*.test.*` file).
- Verification: V1 (`node spikes/tab-reuse/carrel-spike.mjs --self-test` exits 0 and RESULT.md exists); V3 after archive (the owner runs the prototype in Chrome, Safari and Arc and confirms the table).
