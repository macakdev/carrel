# Design: stop-from-web

## Context

See proposal.md (Why). `src/server/app.ts` refuses every method but GET. `createRoots()` only grows. `src/cli/main.ts` closes the server on SIGINT and SIGTERM. Pages hear `folders` and `focus` over `/api/events`; a lost stream shows "Disconnected… Reconnecting". Built on `rename-folder`, whose rows already hold controls.

## Goals / Non-Goals

**Goals:** the R-022 criteria; no way for another site to use the two routes.
**Non-Goals:** adding folders from the page, running in the background.

## Decisions

1. **Guard in one place** (`src/server/actions.ts`): an exact list of two paths; `Origin` must equal `http://<Host>` (the Host is already checked to be loopback) and `x-carrel: 1` must be present. A cross-origin page cannot send the header without a preflight, which gets 405. Alternative: a token in the page; rejected (needs templating of `index.html`, no gain over Origin plus header).
2. **`Roots.remove(id)`** drops the root, closes its watcher once it is open and notifies the change listeners, so the existing `folders` event tells every page. Built routes are kept per opened root, not per id, so a folder added again starts fresh.
3. **Stop:** the route broadcasts `stopped`, answers, and 100 ms later resolves `RunResult.stopped`; the CLI entry closes the server exactly as for Ctrl+C.
4. **Page state `stopped`** wins over `down` until a stream opens again, so the page still recovers when Carrel is restarted on the port.
5. **`Shell` owns the folder list** and replaces the URL when its folder is not in it. This covers removal here, in another tab, and Back to a removed folder.

## Risks / Trade-offs

- [Any page served by Carrel could call the routes] -> documents are sanitised (no scripts), so only the UI's own code runs there.
- [A local program can send both headers] -> it runs as the user and could end the process anyway.

## Agent decisions

- Removing a folder has no confirmation: nothing is lost and `carrel <folder>` brings it back. Stopping closes everything, so it asks once.
- The stopped state is the existing banner with other words, not a full page, so the open document stays readable.
- The dropdown stays open after a removal, so several folders can be removed in a row.
- The folder button is disabled while stopped: none of its actions could work.
- pre-answered G7: no separate board; the dropdown of Reader.Folders is extended in its own style.
- pre-answered: AD-38 accepted by the owner (IN-066, option a).

## Measured values

No performance target in this change. 10,000 files, first document (`e2e/scale-10k.spec.ts`, median of 5): 1609 ms (budget 2000 ms).

## Evidence

- e2e/screenshots/stop-from-web-1280.png: three folders, each row with rename and remove, Stop Carrel under the hint. Matches Reader.Folders apart from the added controls.
- e2e/screenshots/stop-from-web-confirm.png: one folder without a remove control; the confirmation in place, the focus on Stop.
- e2e/screenshots/stop-from-web-stopped.png: the document stays, the banner says Carrel was stopped and gives the command, the header says Stopped.

## Verification

Nothing the owner verifies after archive.

## For CLAUDE.md

The server answers GET only, except the two actions listed in `src/server/actions.ts` (remove a folder, stop the server), which need the page's own Origin and the `x-carrel` header. Display names of folders are browser-side (`src/ui/folder-names.ts`, local storage per root id).

## Requirement mapping

| Criterion (R-022) | Requirement |
| --- | --- |
| Remove control, every tab, URLs stop answering | Remove a folder (Another folder) |
| Current folder switches; last folder has no control | Remove a folder (The folder being read, Last folder) |
| Stop with one confirmation, lock gone, page says so | Stop Carrel from the page |
| Nothing on disk changes; can be added back | Remove a folder (Added again); Actions only from the page |
| Another website cannot do it | Actions only from the page; Only GET is served |

## Cost

- forecast: M · opus · inline · visible · $9.00 · 21.6M tok (priors)
- actual: $1.51 · 2.8M tok · inline · opus×1 · workers 0 · reviewers 1 · calls 16 · end ctx 285k
- variance: -83 % (under)
- category: estimate
- reason: The figure holds only the reviewer: this change was built in the same main context as rename-folder, whose actual includes that work.
