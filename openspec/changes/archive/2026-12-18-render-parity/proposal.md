# Proposal: render-parity

## Why

R-018 asks that documents render what GitHub renders and more (BA-02, AD-28): alerts, footnotes, mark, math, emoji, frontmatter as chips, copy buttons for code and headings, and a print that shows the document alone. The owner chose variant B of Doc.Callouts (AD-33): alerts as tinted cards with a text label, frontmatter chips under the title with an "all properties" control, a code header bar with Copy, a copy-link button right of each heading. AD-31 adds nine Shiki languages as lazy chunks. Math is rendered by KaTeX in the browser and loaded only for documents that contain math (as Mermaid is), so the first paint of a plain document does not change.

## What Changes

- `src/core/render-extras.ts` (new): own markdown-it rules for alerts, `==mark==` and math (`$…$`, `$$…$$`; source-only `span`/`div`).
- `src/core/render.ts`: uses `markdown-it-footnote`, `markdown-it-emoji` and the new rules; frontmatter parsed with `yaml` into chips under the first H1 plus an "all properties" `details.frontmatter` holding a key/value table, raw fallback for invalid YAML; the sanitizer allowlist grows by the new markup only.
- `src/ui/rich.ts`: code blocks get a header bar (language, Copy); headings get a copy-link button; math is drawn by KaTeX (dynamic import of `katex` and its CSS, only when `.math` elements exist); Shiki gets toml, dockerfile, c, cpp, csharp, ruby, php, xml and graphql.
- `src/ui/doc.css`, `src/ui/shell.css`: styles for all of it in both themes, and `@media print` that hides tree, outline, header and search and prints light.
- Dependencies (G2 pre-answered): `markdown-it-footnote` 4.1.0, `markdown-it-emoji` 3.1.0, `yaml` 2.9.1, `katex` 0.19.1, all exact pins that pass pnpm's release-age check (AD-16).
- Tests: Vitest render tests and hostile corpus files, e2e `e2e/render-parity.spec.ts` with screenshots; the existing frontmatter render tests are updated.

## Out of scope

Mermaid zoom, agent XML tags as labelled blocks, wiki links, remote images, server-side KaTeX.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `render-markdown`: alerts, footnotes, mark, emoji, math source markup, frontmatter chips (replaces "Quiet frontmatter"), sanitizer additions.
- `render-rich`: KaTeX lazy load, code header bar, heading copy-link, print, more Shiki languages.

## Impact

- Requirements: R-018 (all five criteria).
- Decisions: AD-28, AD-33, AD-31, AD-15, AD-04, AD-16.
- Boards: Doc.Callouts (variant B).
- Code: `src/core/render.ts`, `src/core/render-extras.ts`, `src/ui/rich.ts`, `src/ui/Doc.tsx` (math and copy wiring only if needed), `src/ui/doc.css`, `src/ui/shell.css`, `test/`, `e2e/`.
- Verification: V1 (Vitest render tests and corpus; Playwright for copy buttons, KaTeX lazy load and print emulation), V2 (screenshots against Doc.Callouts in both themes).
