# Design: render-rich

## Context

See proposal.md (Why). The server (`src/core/render.ts`) already emits `<pre><code class="language-x">` for fences (the sanitizer keeps `language-*` classes on `code`). `src/ui/Doc.tsx` fetches `/api/doc` and inserts the sanitized HTML with `dangerouslySetInnerHTML` into `<article data-testid="doc">`. `src/ui/doc.css` has only the frontmatter, table and image rules. The Vite root is `src/ui` and builds to `dist/ui`. The Reader.Main board shows Inter text, JetBrains Mono for code, a white page with text `#17181A`, secondary `#3B3D42`, muted `#5E6066`, borders `#E4E4DF`, link `#2457D6`, and a column `max-width: 720px`.

Gates: G2 (Shiki and Mermaid are named in the allowed list; no other package), G5 (both libraries are bundled; no request leaves 127.0.0.1; checked by Playwright), G7 (the board shows the document column; dark values are derived and recorded below).

## Goals / Non-Goals

**Goals:** highlighted code, drawn diagrams with a clear error state, theme by `prefers-color-scheme`, a readable measure.

**Non-Goals:** theme toggle, outline, links, server changes.

## Decisions

1. **Where it runs.** A new `src/ui/rich.ts` exports `enhance(root: HTMLElement): Promise<void>`. `Doc.tsx` calls it in a `useEffect` after the HTML is set (dependency: the html string). It finds `pre > code[class*="language-"]` in the article, handles `language-mermaid` with the diagram path and the others with the highlighter, one block at a time inside try/catch so one failure never stops the rest. The server markup stays as is (AD-04).
2. **Shiki, fine grained.** Import from `shiki/core` and `shiki/engine/javascript` (the JS regex engine: no WebAssembly file, no Oniguruma), with explicit language and theme imports (`@shiki/langs/*` or `shiki/langs/*` as the installed version exposes them): `ts`, `tsx`, `js`, `jsx`, `json`, `bash`/`shell`, `yaml`, `markdown`, `html`, `css`, `swift`, `kotlin`, `python`, `diff`, `sql`, `go`, `rust`, `java`. Each language is a dynamic import, so Vite emits one small chunk per language and the browser loads only the ones the document uses. Aliases (`sh`, `zsh`, `typescript`, `yml`, `md`) map to these. The exact import paths are confirmed against the installed version's docs (Context7) when the task runs.
3. **Theme colors through CSS variables.** `createHighlighterCore` with `createCssVariablesTheme()` (Shiki's CSS variables theme; `variablePrefix: "--sh-"`, `fontStyle: true`). The token colors are then defined once in `doc.css` for light and dark under `prefers-color-scheme`. This avoids a dual-theme string of inline colors and re-highlighting when the system theme flips: the browser just swaps the variables. The token palette is chosen to reach AA (4.5:1) on the code background in both schemes and is checked by a unit test with a contrast function over the tokens in `doc.css` values (the numbers live in a `THEME` constant used by a test and mirrored in CSS, see decision 8).
4. **Mermaid, lazily and strict.** `await import("mermaid")` inside `enhance` only when a mermaid block exists, so documents without a diagram do not pay for it. `mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: <"dark" | "default" from matchMedia>, fontFamily: "inherit" })`. For each block: `mermaid.parse(source)` (throws on invalid), then `mermaid.render(id, source)` giving the SVG string; the block `pre` is replaced by `<figure class="diagram" role="img" aria-label="Diagram">` holding the SVG (inserted from Mermaid's own sanitized output with strict level). On a `parse` or `render` error the `pre` stays and `<p class="diagram-error" role="note">Diagram error: <message></p>` is appended after it (message set with `textContent`). Mermaid's `render` leaves a temporary element in `document.body` on error; it is removed in a `finally`. The system theme is read once when the diagram is drawn; a flip of the system theme while the page is open redraws diagrams with a `matchMedia` change listener (the stored sources are kept in `data-source`).
5. **Bundle, no CDN.** Vite bundles both through dynamic imports; the build output has chunks under `dist/ui/assets`. Mermaid itself is large (its own lazy diagram chunks); this is accepted because it is only fetched for documents that use it, and recorded in Measured values. A check greps `dist/ui` for `https?://` URLs in loadable positions; Mermaid and Shiki contain documentation URLs in strings that are never fetched, so the proof is the Playwright host assertion, not the grep, and the grep is limited to `index.html` and `<script src>`/`<link href>`.
6. **Theme tokens in `doc.css`.** `:root { color-scheme: light dark; --bg …; --text …; --muted …; --border …; --link …; --code-bg …; --surface …; --err …; --sh-* … }` with the light values from the board (`#FFFFFF`, `#17181A`, `#3B3D42` secondary, `#5E6066` muted, `#E4E4DF` border, `#2457D6` link, `#F7F7F5` surface) and a `@media (prefers-color-scheme: dark)` block with derived values: bg `#131417`, text `#E8E9EB`, secondary `#C4C6CB`, muted `#9A9DA4`, border `#2D2F34`, link `#8AB0FF`, surface `#1B1C20`. The current CSS uses `GrayText`; it moves to the variables. The board shows only the light theme (the toggle button is a later change); the dark values are derived, an agent decision below.
7. **Measure and typography.** `article { max-width: 32em; margin: 0 auto; padding: 2rem 1.25rem; font: 17px/1.65 Inter, system-ui, sans-serif }` (an `em` width, not `ch`: the `0` glyph is far wider than the average character, so 72ch gave about 100 characters per line; the Playwright measure divides the paragraph width by the canvas-measured average character width and asserts 65-80). Headings use a scale (`h1 1.9em` … `h4 1em`) with tighter line height; `code` uses `JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace` at `0.9em`; `pre` scrolls horizontally inside the column (`overflow-x: auto`); tables and `figure.diagram` scroll or scale (`max-width: 100%; overflow-x: auto`); `blockquote` has a left border. The fonts are system fonts: Inter and JetBrains Mono are named first but not bundled (no web font fetch, G5), so they apply only when installed.
8. **Contrast test.** `test/theme.test.ts` reads `src/ui/doc.css`, extracts the `--text`, `--muted`, `--link`, `--bg`, `--code-bg`, `--sh-*` values of the light block and of the dark block, and asserts a WCAG contrast of at least 4.5 for each text color on its background. No dependency: a 10-line luminance function.
9. **Tests.** Vitest (jsdom is not added, G2): the pure parts live in `rich.ts` as functions that need no DOM where possible: `languageOf(className)` (class to language id or `null`, aliases) and `escapeNote(message)`; the DOM part is checked in the browser. Playwright `e2e/render-rich.spec.ts` serves `e2e/fixtures/rich/` (`README.md` with a `ts` fence, an unknown-language fence, a valid and an invalid `mermaid` fence, a long paragraph) and asserts the scenarios in light and dark (`page.emulateMedia({ colorScheme })`), the host set, `snapshot` unchanged, and writes `e2e/screenshots/render-rich-light.png` and `render-rich-dark.png`. The Playwright browser is already installed by the previous change (G4 allowed it once).

## Risks / Trade-offs

- [Mermaid is heavy] -> lazy dynamic import, only for documents with a diagram; size in Measured values.
- [Mermaid 13.0.0 and its dependencies are very new and may fail pnpm's release-age check] -> pick the newest release that passes the default check (12.4.1 from 2026-12-01 is the candidate), no `minimumReleaseAgeExclude` and no `pnpm-workspace.yaml` (the review rejected that in `render-markdown`). If no version passes, it is a G2 gate, not a workaround.
- [Highlighting after load causes a flash of plain code] -> the plain `pre` is styled the same as the highlighted one (same background and font), so only the token colors appear.
- [Mermaid DOM leftovers on error] -> removed in `finally`, asserted by the e2e (no stray `#d…` elements in `body`).
- [The JS regex engine differs a little from Oniguruma] -> accepted for no WebAssembly and a smaller bundle; the languages in the list are all supported.

## Migration Plan

None. Rollback is reverting the commit.

## Agent decisions

- JS regex engine, not Oniguruma WebAssembly: no `.wasm` asset and a smaller bundle. Alternative: the Oniguruma engine; rejected, extra weight for no gain on this language list.
- CSS-variables theme for Shiki, not two themes with inline colors: one highlight pass and a pure-CSS theme switch. Alternative: `themes: { light, dark }` (dual inline colors); rejected, it needs the `.dark` selector or media-query CSS for each token anyway and is wider.
- Dark values are derived because the board draws light only (the toggle is a later change). Alternative: stop at G7; rejected, the brief names light and dark and gives the AA rule, which the contrast test enforces.
- Fonts are system-installed only (no `@font-face`). Alternative: bundle Inter; rejected, size and the owner's minimal goal.
- Column is `max-width: 32em` (544 px), narrower than the board's 720 px, because the requirement's 65-80 characters at 17px text needs it (the board's 720 px gives about 95). Alternative: 720 px as drawn; rejected, it breaks the measure criterion.
- shiki 4.6.0 and mermaid 12.4.1 pinned (13.0.0 too new for the release-age check); installed without exclusions.
- Highlighting and Mermaid live in a separate `rich.ts` with the DOM walk, not in the sanitizer pipeline: AD-04.

## Measured values

- First document, median of 5 (200 files): 157 ms (limit 2 s).
- Main UI chunk `index-*.js`: 21.1 kB; CSS 2.7 kB (Preact app, no Shiki or Mermaid in it).
- Shiki per language (lazy chunk): typescript 181 kB, swift 87 kB, others smaller; JS engine chunk 58 kB, core 114 kB.
- Mermaid: `mermaid.core` 359 kB plus per-diagram chunks (largest: elk 1.5 MB, loaded only for a diagram type that needs it); fetched only for a document with a diagram.
- Characters per line in the long paragraph: 65-80 (asserted), about 70 at 1280 px.

## Verification

## For CLAUDE.md

Code blocks and Mermaid are enhanced in the browser by `src/ui/rich.ts` (Shiki `shiki/core` with the JS engine and CSS-variable theme; Mermaid imported lazily, strict). Theme tokens are CSS variables in `src/ui/doc.css`; `test/theme.test.ts` pins AA contrast of them.

## Requirement mapping (R-004)

- "Code blocks are syntax highlighted": requirement Highlighted code blocks (decisions 1-3, e2e).
- "Mermaid is drawn; an invalid diagram shows its source plus an error note": requirement Mermaid diagrams (decision 4, e2e).
- "Light/dark follows the system; measure about 65-80 characters": requirements Light and dark theme, Reading measure and typography, No outside requests (decisions 5-8, e2e in both schemes).

## Evidence

- e2e/screenshots/render-rich-light.png: fixture in light scheme, highlighted ts block, plain unknown block, drawn flowchart, invalid diagram source with red error note, 65-80 character paragraph; colors and typography match Reader.Main light tokens, column narrower (see Agent decisions).
- e2e/screenshots/render-rich-dark.png: same fixture in dark scheme; dark page, tokens, diagram and error note all readable.

## Cost

- forecast: M · sonnet · visible · $3.47 · 11.7M tok (pooled n=16)
- actual: $1.20 · 2.9M tok · wave · sonnet×2 · workers 2 · reviewers 1 · calls 43 · end ctx 92k
- variance: -66 % (under)
- category: estimate
- reason: The change cost less than the pooled priors because the libraries were pre-approved and the proposal pinned the approach, so no gate occurred.
