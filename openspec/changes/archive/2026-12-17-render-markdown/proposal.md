# Proposal: render-markdown

## Why

R-004 asks that documents render cleanly with tables, task lists and quiet frontmatter, and that they are safe. `open-first-doc` shows a plain render with raw HTML escaped; agent-written docs use GFM tables, task lists and frontmatter, and sometimes raw HTML and images. This change builds the real render pipeline in `core/render` and the image route. It serves two R-004 criteria it owns: "GFM tables, task lists and quiet frontmatter (collapsed, muted) render" and "Scripts in raw HTML never run (named sanitizer); images inside the folder are served". AD-03 (sanitised HTML, path jail, read-only) and AD-04 (Markdown rendered on the server) shape it.

## What Changes

- `src/core/render.ts`: markdown-it with tables, task lists (`- [ ]`, `- [x]`), heading ids (GitHub-style slugs, unique per document) and frontmatter (a leading `---` block shown as a collapsed, muted `<details>`); raw HTML is allowed into markdown-it and then cleaned by `sanitize-html` with an explicit allowlist, named and justified in a comment in the code.
- `src/server/routes/asset.ts`: `GET /api/asset?path=<root-relative>` serves an image that sits inside the served folder, with the same path jail as `/api/doc`, an image-extension allowlist and safe headers.
- Relative `<img src>` in a document is rewritten to `/api/asset?path=<doc-folder-relative, resolved>`; an image with an absolute or remote URL loses its `src` (no network call at runtime).
- A small shared path-jail helper used by both routes.
- `src/ui/doc.css` with the muted frontmatter, tables and task list basics (no theming, which is `render-rich`).
- Add `sanitize-html` (runtime) and `@types/sanitize-html` (dev). G2 allows "a named sanitizer"; this is the one.
- Tests: Vitest on render and sanitizer, API tests for assets, a Playwright check on a fixture doc with a screenshot.

## Out of scope

- No Shiki highlighting, no Mermaid, no theming or light/dark (`render-rich`).
- No link rewriting between documents (`doc-links`); only image sources are rewritten.
- No full hostile corpus (`read-only-security`); this change tests the common script, event-handler and `javascript:` cases.

## Capabilities

### New Capabilities

- `render-markdown`: GFM rendering, heading ids, quiet frontmatter, the named sanitizer and the image route.

### Modified Capabilities

- `open-first-doc`: "Plain render" no longer says raw HTML is escaped without a plugin; rendering moves to `render-markdown`.

## Impact

- Requirements: R-004 (two criteria listed above).
- Decisions: AD-03, AD-04.
- Boards: Reader.Main (the document column).
- Code: `package.json`, `pnpm-lock.yaml`, `src/core/render.ts`, new `src/server/jail.ts`, `src/server/routes/{asset,doc,index}.ts`, `src/ui/{Doc.tsx,doc.css,main.tsx}`, `test/`, `e2e/`; `product/` is not touched.
- Verification: V1 (Vitest on render and sanitizer, a Playwright check), V2 (screenshot of the fixture doc against Reader.Main).
