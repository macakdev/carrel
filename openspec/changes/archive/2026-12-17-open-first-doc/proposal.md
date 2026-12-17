# Proposal: open-first-doc

## Why

R-001 asks that `carrel [folder]` serves a folder and shows the first document in under 2 s. `app-toolchain` built the server, the UI shell and the browser-test harness, but the page is a placeholder and nothing reads the folder. This change adds the thinnest path from folder to text: scan, plain render, one API route and a page that shows the first document. It serves the two R-001 criteria it owns: "from process spawn to first doc text visible < 2 s (median of 5, 200-file fixture, built package)" and "first doc opened is README.md or index.md if present, else the first in tree order". AD-04 (Markdown rendered on the server) and AD-05 (all state in memory) shape it: the server scans and renders, nothing is cached on disk.

## What Changes

- `src/core/scan.ts`: walks the served folder, ignores dot directories, `node_modules` and `.git`, returns the Markdown files in tree order.
- `src/core/first-doc.ts`: picks README.md or index.md at the root when present, else the first file in tree order.
- `src/core/render.ts`: a plain markdown-it render (raw HTML escaped, no plugins).
- `src/server/routes/doc.ts`: `GET /api/doc?path=<root-relative>` returns `{ path, html }`; without `path` it returns the first doc; a path outside the root, a non-Markdown file or an ignored directory is refused; no Markdown at all answers 404 with a plain sentence.
- `src/ui/App.tsx` and a `Doc` component: fetch `/api/doc` and show the document as text; when no Markdown exists, one plain sentence (Reader.Empty).
- Add `markdown-it` (runtime) and `@types/markdown-it` (dev); both are on the G2 list.
- Tests: unit tests for scan, first-doc choice, render and the API; a generated 200-file fixture and a timing e2e (median of 5, spawn to first doc text) in `pnpm run ci`.

## Out of scope

- No tree UI.
- No sanitizer, Shiki or Mermaid.
- No outline.
- No links between documents.
- Reader.Empty is only a plain sentence when no Markdown is found.

## Capabilities

### New Capabilities

- `open-first-doc`: scanning a folder for Markdown, choosing the first document, rendering it plain on the server, serving it, and showing it fast.

### Modified Capabilities

- `app-toolchain`: "Page loads end to end" no longer describes a placeholder page; the page shows the first document.

## Impact

- Requirements: R-001 (criteria "first doc text visible < 2 s" and "first doc opened is README.md or index.md").
- Decisions: AD-04, AD-05.
- Boards: no board.
- Code: `package.json`, `pnpm-lock.yaml`, new `src/core/{scan,first-doc,render}.ts`, `src/server/routes/doc.ts`, `src/server/routes/index.ts`, `src/server/app.ts`, `src/ui/App.tsx`, `src/ui/Doc.tsx`, `test/`, `e2e/`; `product/` is not touched.
- Verification: V1 (`pnpm run ci` green with the timing e2e and unit tests for first-doc choice).
