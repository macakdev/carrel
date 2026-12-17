# Spike result: tab reuse on a repeat run (R-002, AD-08)

Question: when `carrel` runs again for a folder whose page is already open, can it bring that tab to the front in Chrome, Safari and Arc on macOS, or only update it?

Short answer: the server side works headless (a repeat run finds the per-root server, sends an SSE `focus` event, opens nothing). In the browser, only `osascript` is expected to raise the tab, and it costs a macOS Automation permission prompt per browser. `window.focus()` and `window.name` are not expected to raise a tab in any of the three. The `tab-reuse` change should say "already open" and never promise that the tab comes to the front.

## Results per browser

Each cell is raise (the tab comes to the front), update only (the page gets the event and changes, the tab stays where it is) or nothing (no effect, or a new tab). Every cell is **expected**, from the basis in the notes below; the prototype has not driven a real browser (design.md, Decision 6). The owner confirms or corrects each cell in V3 and fills the last column.

| Browser | SSE focus event + `window.focus()` | `window.name` trampoline | `osascript` | Confirmed in V3 |
| --- | --- | --- | --- | --- |
| Chrome | update only (expected, [1]) | nothing: a new tab or a blocked popup (expected, [2]) | raise after the Automation prompt is allowed (expected, [3]) | – |
| Safari | update only (expected, [1]) | nothing: a new tab or a blocked popup (expected, [2]) | raise after the Automation prompt is allowed (expected, [3]) | – |
| Arc | update only (expected, [1], Chromium) | nothing: a new tab or a blocked popup (expected, [2], Chromium) | raise, switching to the tab's space (expected, [3], [4]) | – |

Notes, the basis of each expectation:

1. **`window.focus()`.** Browsers honour it only for a window the page opened itself or with user activation; a top-level tab cannot pull itself in front of its siblings or bring the browser app over another app. The SSE event still arrives (Chrome and Arc keep EventSource connections in background tabs; Safari can delay timers in a background tab), so the page updates: the prototype flashes the title (`● carrel: already open`) and logs the event, which the owner can see in the tab strip.
2. **`window.name`.** The trampoline is opened by macOS `open`, so it is a new top-level tab with no opener. A named lookup (`window.open(url, "carrel-<id>")`) only finds a tab in the same browsing context group, which the old carrel tab is not, so the browser opens yet another tab. Without a user click the popup blocker refuses `window.open` outright (the trampoline then says "blocked" and offers a button). Either way the old tab is not reused, and the trampoline itself is one more tab, which is worse than doing nothing.
3. **`osascript`.** Chrome's dictionary has `active tab index` and window `index`, Safari's has `current tab` and window `index`; with `activate` the app comes in front of other apps. The first run triggers the macOS prompt "Terminal wants to control <browser>" (Privacy & Security › Automation); denied means the script fails with error -1743 and the cell is nothing. The prototype judges the result by the page's own state before and after the script, not by the script's "raised" text.
4. **Arc.** Arc keeps tabs in spaces; the script focuses the tab's space, then selects the tab. Tabs in a Little Arc window or a closed space may not be listed; that would show as "not found".

## How to confirm (V3)

Per browser: start the first run in terminal A, put another tab or another app in front, then run each repeat command in terminal B and look at the browser. Terminal B prints `already open: …` and the result the page reported; the page lists every event with its state before and after. Stop terminal A with Ctrl-C and close the carrel tab before moving to the next browser.

| Browser | Terminal A (first run, opens the page once) | Terminal B (repeat run, one per attempt) |
| --- | --- | --- |
| **Chrome** | `node spikes/tab-reuse/carrel-spike.mjs spikes/tab-reuse --browser chrome` | `node spikes/tab-reuse/carrel-spike.mjs spikes/tab-reuse --browser chrome --attempt focus`<br>`node spikes/tab-reuse/carrel-spike.mjs spikes/tab-reuse --browser chrome --attempt name`<br>`node spikes/tab-reuse/carrel-spike.mjs spikes/tab-reuse --browser chrome --attempt osascript` |
| **Safari** | `node spikes/tab-reuse/carrel-spike.mjs spikes/tab-reuse --browser safari` | `node spikes/tab-reuse/carrel-spike.mjs spikes/tab-reuse --browser safari --attempt focus`<br>`node spikes/tab-reuse/carrel-spike.mjs spikes/tab-reuse --browser safari --attempt name`<br>`node spikes/tab-reuse/carrel-spike.mjs spikes/tab-reuse --browser safari --attempt osascript` |
| **Arc** | `node spikes/tab-reuse/carrel-spike.mjs spikes/tab-reuse --browser arc` | `node spikes/tab-reuse/carrel-spike.mjs spikes/tab-reuse --browser arc --attempt focus`<br>`node spikes/tab-reuse/carrel-spike.mjs spikes/tab-reuse --browser arc --attempt name`<br>`node spikes/tab-reuse/carrel-spike.mjs spikes/tab-reuse --browser arc --attempt osascript` |

Reading the output:

- `focus: raise` or `osascript: raise`: the page went from hidden or unfocused to visible and focused. `update only`: it reacted but stayed behind. `nothing`: no report came back within 2 s (or the script failed). `inconclusive`: the page was already in front; put something else in front and repeat.
- `name: reused`: one page stayed connected and it reloaded through the name. `name: new tab`: a second page connected. `name: nothing`: no page reloaded (the popup was blocked; try the trampoline's button for the with-a-click case and note it).
- Run `name` last in each browser: a `new tab` result leaves two carrel pages open, which changes what the other attempts see.
- `--print-script` prints the AppleScript without running it, for example `node spikes/tab-reuse/carrel-spike.mjs spikes/tab-reuse --browser arc --print-script`.
- The port comes from the folder (47000 + hash); if it is taken by something else the run tries the next four, and `--port <n>` overrides it.

## Self-test (V1)

`node spikes/tab-reuse/carrel-spike.mjs --self-test` runs without a browser: a stub opener counts calls, an in-process client connects over SSE and answers each focus event, the server runs on an ephemeral port on 127.0.0.1. Output on Node 23.11 (macOS):

```
pass: first run starts the server and calls the opener once
pass: run with no page connected calls the opener exactly once
pass: repeat run with a connected page: focus event sent, "already open", zero opener calls, exit 0
pass: after the page left, a run calls the opener exactly once
pass: name attempt, named tab reused: "name: reused", one opener call to the trampoline
pass: name attempt, browser opened a second page: "name: new tab"
pass: osascript attempt: script run once for this URL, zero opener calls
pass: raise script for chrome targets Google Chrome and the page URL
pass: raise script for safari targets Safari and the page URL
pass: raise script for arc targets Arc and the page URL
elapsed: 645 ms; focus round trip: 1 ms
self-test: all passed
```

The prototype uses `node:` built-ins only, listens on 127.0.0.1 only, its pages reference only relative paths, and it writes nothing into the folder it serves.

## Recommendation for the `tab-reuse` change

**Mechanism (AD-08, unchanged):** one server per folder, found again by a repeat run; a page connected over SSE.

1. A repeat run for the same folder with at least one page connected sends the SSE `focus` event and opens nothing (zero opener calls, exit 0).
2. On that event the page updates itself: it flashes its title (`● …`) for a few seconds and calls `window.focus()` as a best effort. The call is harmless and costs nothing, but nothing may depend on it.
3. With no page connected, the run calls the opener exactly once (the browser opens a new tab).
4. **Drop `window.name`:** it does not find a tab the OS opened, it is popup-blocked without a click, and it leaves an extra tab.
5. **Defer `osascript`:** it is the only mechanism expected to raise the tab, but it needs a script per browser, knowing which browser holds the tab, and the macOS Automation permission prompt on first use. If wanted, it can come later as an explicit opt-in flag (for example `--raise`), never as the default, and not in `tab-reuse`.

Fallback order: SSE focus event (always) → nothing else by default → opener once only when no page is connected.

**Wording the CLI prints on a repeat run** (contains "already open", promises no raise):

```
carrel: already open at http://127.0.0.1:<port>/ (switch to the tab marked ● in your browser)
```

**The CLI must not say** "brought to front", "focused" or "switched to the tab": per the table, no default mechanism raises the tab in Chrome, Safari or Arc. If V3 shows a browser where the focus event does raise the tab, the wording still holds; only the table changes.
