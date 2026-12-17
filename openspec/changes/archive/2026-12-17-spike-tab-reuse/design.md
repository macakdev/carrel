# Design: spike-tab-reuse

## Context

See proposal.md (Why). The repo has no server yet: `src/` holds only `src/cli/main.ts` and `src/core/version.ts`, and Hono is not installed. `tsconfig.json` includes only `src` and `test`; Vitest picks up only `*.test.*`/`*.spec.*` files. A prototype under `spikes/tab-reuse/` written as plain `.mjs` with no test file therefore stays outside typecheck, Vitest and the build, and `pnpm run ci` is unaffected.

Constraints from the gates: no runtime dependency (G2), no network call beyond 127.0.0.1 and no CDN asset (G5), no write into the served root (G5), nothing under `~`, no browser profile or system setting touched by the worker (G4).

## Goals / Non-Goals

**Goals:**
- A prototype that reproduces AD-08's mechanism (per-root server, SSE `focus` event) closely enough that its browser results transfer to the `tab-reuse` change.
- A self-test that proves the server-side behaviour headless (V1).
- A table and a recommendation the owner can confirm in V3 with one command per browser and attempt.

**Non-Goals:**
- Reusing anything from the prototype in `src/`; `tab-reuse` writes its own code on Hono.
- Rendering Markdown; the page only shows what the attempts did.
- The R-002 criteria owned by `tab-reuse` (opener counts, "already open", different folder) as product behaviour; the prototype mirrors the first two only to make the spike faithful.

## Decisions

1. **Plain `node:http` in one ESM file, `spikes/tab-reuse/carrel-spike.mjs`.** No dependency, runs with `node` (>= 22.12). Alternative: Hono like the product; rejected because it needs a dependency in `package.json` (out of scope).
2. **Per-root identity by port.** The root is `realpath`ed, hashed with SHA-1, and mapped to a port in 47000-47999; `GET /__spike/hello` returns `{root, clients}` so a run can tell its own server from a collision (on mismatch it tries the next port, up to 5). `--port <n>` overrides. No state file, so nothing is written into the root or under `~`. Alternative: a lock file with the port; rejected (where to write it is a G4/G5 question the spike does not need).
3. **Repeat run talks to the server over HTTP.** A run that finds its server asks it `POST /__spike/focus?attempt=<a>`; the server broadcasts `event: focus` to all SSE clients, waits up to 2 s for the page's `POST /__spike/report` and returns the report, which the run prints. With zero clients the run calls the opener once instead. This mirrors R-002 (zero opener calls when connected, one when not).
4. **Opener is injectable.** `--opener open` (default) spawns macOS `open [-a <app>] <url>`; `--opener log` prints `opener: <url>` and counts. The self-test uses an in-process counter.
5. **Three attempts, one flag: `--attempt focus|name|osascript`, with `--browser chrome|safari|arc`** (maps to the app names "Google Chrome", "Safari", "Arc").
   - `focus`: the page, on the `focus` event, records `document.hasFocus()` and `document.visibilityState` before, calls `window.focus()`, records them again after 300 ms, flashes `document.title`, and reports. Result is raise if the state went from hidden/unfocused to visible+focused, update only if the page reacted but stayed hidden, nothing if no report came.
   - `name`: the page sets `window.name = "carrel-<hash>"`. The repeat run opens `/__spike/trampoline` with the opener; the trampoline calls `window.open("/?via=name", "carrel-<hash>")` and then `window.close()`. The server counts SSE connections by `via`: if the old page reconnected with `via=name` and the page count stayed 1, the named tab was reused; if the count went to 2, a new tab opened (nothing). This attempt needs one opener call by nature.
   - `osascript`: the repeat run runs `osascript -e <script>` from `spikes/tab-reuse/raise.mjs`, which per browser finds the tab whose URL starts with `http://127.0.0.1:<port>/`, selects it, brings its window to the front and activates the app (Chrome: `active tab index` + `index of window`; Safari: `current tab` + `index of window`; Arc: `select` on the tab). `--print-script` prints the script instead of running it.
6. **The worker establishes the server side headless and the browser side from documented behaviour; the owner confirms in V3.** The apply run runs only `--self-test` (stub opener, an in-process SSE client over `http.get`), never a real browser, `open` or `osascript`: those touch the owner's browser profiles and trigger a macOS Automation (TCC) permission prompt, which is G4 territory, and the brief puts the in-browser check in V3 after archive. Each table cell in RESULT.md says how it was established ("expected: <source/reason>") so the owner can confirm or correct it. Alternative: drive the browsers from the worker; rejected for G4 and because the result would depend on the owner's profiles anyway.
7. **Everything the page needs is inline** (HTML, CSS, JS in `spikes/tab-reuse/page.html` and `trampoline.html`, read once at start). No external asset (G5).

## Risks / Trade-offs

- [The expected cells could be wrong for a current browser version] → each cell names its basis and the exact command to confirm it; V3 is the owner's check after archive.
- [Port derived from a hash can collide with another process] → `hello` check plus up to 5 probes; `--port` override; the self-test uses an ephemeral port (0) so it never picks a fixed port.
- [`window.close()` on the trampoline can be refused] → the trampoline shows "you can close this tab" and the server still counts pages, so the result stays observable.
- [Arc's AppleScript dictionary differs from Chrome's (spaces)] → the Arc script is kept separate and RESULT.md notes the space switch as part of the cell.

## Migration Plan

None: new files under `spikes/tab-reuse/` only. Rollback is deleting the folder.

## Agent decisions

- Capability name `tab-reuse-spike` taken from the Tracker row's Capability column. Alternative: fold the results into the future `tab-reuse` capability; rejected because that capability belongs to the `tab-reuse` change.
- The worker does not open real browsers or run `osascript` (Decision 6); the table cells are marked "expected" with their basis and are confirmed by the owner in V3. Alternative: stop at G4 to ask for permission to drive the owner's browsers; rejected because the brief already assigns the in-browser check to V3 after archive.
- The prototype is a `.mjs` file without a Vitest test; V1 is `node spikes/tab-reuse/carrel-spike.mjs --self-test`. Alternative: a `*.test.ts` under `spikes/`; rejected because Vitest would pick it up and the spike would join `pnpm run ci`, which a throwaway prototype should not.
- The self-test also covers "no client connected → exactly one opener call" though that criterion belongs to `tab-reuse`; it costs a few lines and shows the prototype is faithful to AD-08.
- Apply run: the spec sentence "zero opener calls on a repeat run" is scoped to the default `focus` attempt (and `osascript`); the `name` attempt makes one opener call by nature (Decision 5), which the proposal already said. Alternative: leave the sentence unscoped; rejected because the spec would then contradict Decision 5.
- Apply run: the `osascript` attempt asks the page for its state before (`attempt=probe`) and after (`attempt=check`) the script, and the page calls `window.focus()` only for `attempt=focus`, so each attempt is judged on its own. Alternative: judge osascript only by its exit code; rejected because "raised" from the script does not prove the page came to the front.
- Apply run: the AppleScript was not compiled or run (`osacompile`, `osascript`); compiling reads each browser's dictionary and running triggers the Automation prompt (Decision 6). Its correctness is part of V3.

## Measured values

Node 23.11.0 on macOS, in-process fake page (no browser), median of 5 runs of `node spikes/tab-reuse/carrel-spike.mjs --self-test`:

- After task group 1 (4 scenarios): self-test 36 ms (34-38), focus event to report round trip 1 ms.
- After task group 2 (10 scenarios): self-test 645 ms (643-648; two `name` scenarios each wait 300 ms by design), focus round trip 1 ms (0-1).
- A real browser adds its own delay to the round trip (the page waits 300 ms after `window.focus()`, more if a background tab's timers are throttled); the server waits up to 2000 ms for the report.

## Verification

V3, after archive: the owner runs the prototype in Chrome, Safari and Arc on macOS (commands in `spikes/tab-reuse/RESULT.md`, "How to confirm") and confirms or corrects each cell of the table.

## For CLAUDE.md

`spikes/` holds throwaway prototypes run with plain `node`; they are outside typecheck, Vitest and the build. Tab-reuse findings: `spikes/tab-reuse/RESULT.md`.

## Requirement mapping

| R criterion | Owner | Requirement in this change |
| --- | --- | --- |
| R-002: one SSE client connected, second run exits 0, zero opener calls, "already open" | `tab-reuse` | mirrored only in the prototype: "Prototype reuses a connected page on a repeat run" |
| R-002: no client connected, exactly one opener call | `tab-reuse` | mirrored only in the prototype: "Prototype reuses a connected page on a repeat run" |
| R-002: a different folder gets its own server | `tab-reuse` | not in this change (Decision 2 keys the prototype's server by root) |
| R-002 spike: per browser (Chrome, Safari, Arc) the focus event, window.name and osascript results are recorded | `spike-tab-reuse` | "Per-browser results are recorded" |
| R-002 spike: a recommended wording and mechanism for tab reuse is written down | `spike-tab-reuse` | "Recommendation for the tab-reuse change" |

## Cost

- forecast: S (spike) · opus · $4.80 · 11.5M tok (priors)
- actual: $2.51 · 3.3M tok · wave · opus×2 · workers 2 · reviewers 0 · calls 42 · end ctx 109k
- variance: -48 % (under)
- category: estimate
- reason: The spike was cheaper than the priors assumed because the worker built a self-testing prototype and never drove real browsers.
