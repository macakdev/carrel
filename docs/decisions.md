# Architecture decisions

Short records of the choices that shape carrel, with the reason for each. Comments in the source code refer to them by number (`AD-03`, …). Numbers are stable; a gap means a decision that only concerned project logistics and is not listed here.

Status is **accepted** (built and relied on) or **proposed** (built, but still open to change).

| ID                                                           | Decision                                                                                                                                    | Status                   |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| [AD-01](#ad-01-local-hono-server-and-browser-ui)             | A local Hono server and a browser UI, not Electron or native.                                                                               | accepted                 |
| [AD-02](#ad-02-typescript-on-node-2212-distributed-on-npm)   | TypeScript on Node 22.12+, distributed on npm.                                                                                              | accepted                 |
| [AD-03](#ad-03-read-only-and-local-security)                 | Read-only; bind 127.0.0.1; path jail; sanitised HTML; Host check.                                                                           | accepted                 |
| [AD-04](#ad-04-server-side-markdown-rendering)               | Markdown rendered on the server; Mermaid and highlighting in the browser.                                                                   | accepted                 |
| [AD-05](#ad-05-state-in-memory-only)                         | All state in memory; only a lock file in the OS state directory.                                                                            | accepted                 |
| [AD-06](#ad-06-wiki-links-by-basename)                       | Wiki links resolve by basename, case-insensitive, nearest wins.                                                                             | proposed (not built yet) |
| [AD-07](#ad-07-minisearch-in-memory)                         | Search with in-memory MiniSearch on the server.                                                                                             | accepted                 |
| [AD-08](#ad-08-tab-reuse-via-per-root-server-and-sse-focus)  | Per-root server and an SSE focus event.                                                                                                     | accepted                 |
| [AD-09](#ad-09-vitest-and-playwright-one-ci-script)          | Vitest for core and HTTP, Playwright for UI and screenshots; an opener seam keeps CI from opening a browser.                                | accepted                 |
| [AD-10](#ad-10-mit-license)                                  | MIT.                                                                                                                                        | accepted                 |
| [AD-11](#ad-11-minimal-id-references)                        | `R-`, `AD-`, `UC-`, `D-` plus a number resolve to the defining heading or list item and count in "Linked from".                             | accepted                 |
| [AD-13](#ad-13-default-port-4747-with-fallback)              | Default port 4747, falling back up to 20 ports; `--port 0` means any port.                                                                  | proposed                 |
| [AD-14](#ad-14-first-document-and-tree-order)                | The first document is `README.md` or `index.md` at the root; the tree lists subfolders first, then files, by code-unit order.               | proposed                 |
| [AD-15](#ad-15-raw-html-is-sanitized-not-escaped)            | Raw HTML in Markdown passes an allowlist sanitizer; scripts, event handlers, `javascript:` links and remote images are removed.             | proposed                 |
| [AD-16](#ad-16-the-sanitizer-is-pinned)                      | `sanitize-html` is pinned to an exact version.                                                                                              | proposed                 |
| [AD-17](#ad-17-eager-link-index-background-search-index)     | The link index is built eagerly in the parse pass; the search index is built in the background; a changed file is re-indexed incrementally. | accepted                 |
| [AD-18](#ad-18-linked-from-after-first-paint)                | "Linked from" may appear after first paint.                                                                                                 | accepted                 |
| [AD-20](#ad-20-windows-is-a-goal-not-yet-supported)          | Windows is a goal; macOS and Linux are supported today.                                                                                     | accepted                 |
| [AD-21](#ad-21-lazy-id-index)                                | ID references resolve against a lazily built index of the whole folder.                                                                     | proposed                 |
| [AD-23](#ad-23-linked-from-is-capped-at-50-entries)          | "Linked from" lists at most 50 documents; the response carries the full count.                                                              | proposed                 |
| [AD-24](#ad-24-document-first-list-after)                    | `/api/doc` takes `linked=0` and `linked=only`, so first paint never waits for the link index.                                               | proposed                 |
| [AD-25](#ad-25-light-by-default-a-toggle-the-system-ignored) | Light by default, switched with a header toggle; the system preference is not followed.                                                     | accepted                 |

## Rationale

### AD-01 Local Hono server and browser UI

A browser is already installed, already renders Markdown well and already has search, zoom and accessibility. A small local server gives carrel everything it needs without shipping a runtime like Electron.

### AD-02 TypeScript on Node 22.12+, distributed on npm

One language for the server and the UI, and `npx carrel-md` needs no install step.

### AD-03 Read-only and local security

Documents written by people or agents are untrusted input. The promise is: carrel never writes to the folder it serves, listens only on `127.0.0.1`, rejects requests with a foreign `Host` header, keeps every file access inside the served folder (path jail, symlinks included) and sanitises everything it renders. Writes to disk are allowed only in `src/server/session/` and a lint rule enforces it.

### AD-04 Server-side Markdown rendering

Link rewriting happens in one place, and the browser bundle stays small with few dependencies.

### AD-05 State in memory only

Keeps the read-only promise and avoids a database or cache directory. The only file carrel writes is a small lock file in the OS state directory so a second run can find the first.

### AD-06 Wiki links by basename

`[[note]]` links as known from Obsidian. Not built yet.

### AD-07 MiniSearch in memory

Simple, no native dependency, fast enough on 10,000 files (see AD-17).

### AD-08 Tab reuse via per-root server and SSE focus

Browsers cannot raise a tab from a command line. A second run for the same folder talks to the running server, which tells the open page over Server-Sent Events to flash its title. With no page connected, a new tab opens.

### AD-09 Vitest and Playwright, one ci script

Each change is checked by one command: `pnpm run ci`. The CLI takes an opener function, so tests never launch a real browser.

### AD-10 MIT license

Permissive and familiar for a small developer tool.

### AD-11 Minimal ID references

Many documentation sets link by ID (`R-013`) instead of by link. carrel resolves such IDs to the heading or list item that defines them and lists them under "Linked from".

### AD-13 Default port 4747 with fallback

A fixed default makes the URL predictable; a busy port moves to the next free one. Tests use `--port 0`.

### AD-14 First document and tree order

"First document" refers to the folder being served. Folders-first matches the file tree, and code-unit order does not depend on the machine's locale.

### AD-15 Raw HTML is sanitized, not escaped

Documents legitimately contain HTML such as `<details>`. An allowlist sanitizer keeps them readable while removing scripts and third-party requests.

### AD-16 The sanitizer is pinned

The sanitizer is the security boundary for rendered documents, so its version is pinned exactly and updated deliberately.

### AD-17 Eager link index, background search index

Measured on 10,000 files (warm cache, median of 5): the first document is readable at 69 ms, the link index is complete at about 970 ms, the search index takes 2.4 s to build (it blocks the thread, so it is built in the background and never sits on the start path), a query takes 6 ms and a one-file update 0.8 ms. See `spikes/scale-10k/RESULT.md`.

### AD-18 "Linked from" after first paint

On 10,000 files the first document is readable at 69 ms and the link index is complete at about 0.9 s, so the section fills in just after paint without delaying the start.

### AD-20 Windows is a goal, not yet supported

Paths, the symlink jail and the opener need work before Windows is supported. macOS and Linux are the supported platforms for now.

### AD-21 Lazy ID index

Building the ID index at startup would sit on the first-document path, and most documents contain no IDs. A definition is a heading or list item that begins with the ID; IDs inside headings are not linked.

### AD-23 "Linked from" is capped at 50 entries

Each entry needs the linking file read for its context line. A map that links to every document would otherwise read the whole folder for one request.

### AD-24 Document first, list after

On 10,000 files the document answers in 13 ms with `linked=0`; the list follows about 1.15 s later on a cold index.

### AD-25 Light by default, a toggle, the system ignored

A light first view with an explicit switch. The choice is stored in `localStorage`, a browser-side setting, not a write into the served folder, so AD-03 holds. An inline script applies it before first paint.
