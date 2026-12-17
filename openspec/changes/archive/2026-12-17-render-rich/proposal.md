# Proposal: render-rich

## Why

R-004 asks that documents render cleanly, with code, Mermaid and the system theme. `render-markdown` delivered tables, task lists, frontmatter and the sanitizer; code blocks are still plain `pre` text, a `mermaid` fence is just code, and there is no theme or reading typography. This change serves the three R-004 criteria it owns: "Code blocks are syntax highlighted", "Mermaid is drawn; an invalid diagram shows its source plus an error note" and "Light/dark follows the system; measure about 65-80 characters". AD-04 puts both libraries in the browser, so the bundle stays free of a CDN and the server stays thin.

## What Changes

- Shiki highlights fenced code in the browser (fine-grained `shiki/core` bundle, a short list of languages, themes `github-light` and `github-dark`, colors switched by `prefers-color-scheme` through CSS variables). Languages outside the list stay plain.
- Mermaid draws a `mermaid` fence as inline SVG in the browser (loaded lazily, only when a document has such a block). An invalid diagram keeps its source in a `pre` and shows an error note.
- `src/ui/doc.css`: light and dark color tokens following `prefers-color-scheme`, AA text contrast in both, a 65-80 character measure for the reading column, reading typography (font stack, size, line height, headings, code, blockquote).
- Both libraries are bundled by Vite (no CDN, no request outside 127.0.0.1).
- Add `shiki` and `mermaid` as dependencies (G2 allows both by name); versions are fixed at apply time by the release-age check.
- Tests: Vitest on the code-block markup and the highlighter and diagram helpers, a Playwright fixture with a code block, a valid and an invalid diagram in light and dark, with screenshots.

## Out of scope

- Theme toggle, outline, links (`outline-panel`, `doc-links`).
- Server-side changes to the sanitizer or the render pipeline beyond what the fence markup needs.

## Capabilities

### New Capabilities

- `render-rich`: highlighting, Mermaid, theme tokens and reading measure.

### Modified Capabilities

None.

## Impact

- Requirements: R-004 (three criteria above).
- Decisions: AD-04 (Mermaid and highlighting in the browser).
- Boards: Reader.Main (the document column: typography, code and diagram look).
- Code: `package.json`, `pnpm-lock.yaml`, `src/ui/{Doc.tsx,doc.css,main.tsx}`, new `src/ui/rich.ts`, `test/`, `e2e/`; `src/core/render.ts` unchanged unless the fence markup needs it.
- Verification: V1 (Playwright asserts on the DOM and that no host except 127.0.0.1 is requested), V2 (light and dark screenshots against Reader.Main).
