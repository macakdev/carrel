# Tasks

Per-task check: `pnpm run check` (ship.ci_task) plus the command named in the task. Full `pnpm run ci` once after the last task. Line ranges are hints. The four dependencies are already installed and committed by the propose run; the worktree may need `pnpm install --frozen-lockfile`.

## 1. Dependencies and types

- [x] 1.1 `package.json`: confirm `markdown-it-footnote` 4.1.0, `markdown-it-emoji` 3.1.0, `yaml` 2.9.1, `katex` 0.19.1 are exact pins (no `^`); name them in `report.json` notes. Create `src/core/untyped.d.ts` declaring the modules whose types are missing (`markdown-it-footnote`, `markdown-it-emoji`, `katex` if needed). Check: `pnpm run check`.

## 2. Server rendering

- [x] 2.1 Create `src/core/render-extras.ts` with `alertsPlugin`, `markPlugin`, `mathPlugin` (decision 1); create `test/render-extras.test.ts` (alert kinds and case, plain blockquote, nested content, mark, inline and block math, money, escaped `\$`, code untouched). Check: `pnpm exec vitest run test/render-extras.test.ts` in a slot.
- [x] 2.2 `src/core/render.ts` (`md` setup about 56-58): `md.use` the three plugins, `markdown-it-footnote` (override `footnote_ref` renderer so the id is on the `sup`), `markdown-it-emoji` full with `shortcuts: {}`. Extend `SANITIZE` (about 12-50) per decision 4 and keep `class` in the `a` transform (about 262-270). Add tests to `test/render.test.ts` for footnotes, mark, emoji, alerts and sanitizer output. Check: `pnpm run check`.
- [x] 2.3 `src/core/render.ts` `frontmatterHtml` (about 200-202) and `renderMarkdown` (about 252-282): YAML chips plus `details.frontmatter` table, raw fallback, insertion after the first H1, whole string sanitised (decision 3). Rewrite the three frontmatter tests in `test/render.test.ts` (about 34-55) and add chip, table, nested, invalid-YAML and no-H1 scenarios. Check: `pnpm run check`.
- [x] 2.4 Hostile corpus: create `test/corpus/alerts.md`, `footnotes.md`, `math.md` (script in alert text, `onerror` in raw HTML inside an alert, javascript link in a footnote, class and id injection through raw HTML, math containing `<script>`); raise the count in `test/hostile.test.ts` (about 25). Check: `pnpm exec vitest run test/hostile.test.ts` in a slot.

## 3. Browser

- [x] 3.1 `src/ui/rich.ts` (`ALIASES`, `LOADERS` about 7-50): add the nine languages (decision 9); extend `test/rich.test.ts`. Check: `pnpm run check`.
- [x] 3.2 Create `src/ui/copy.ts` (`copyText`); `src/ui/rich.ts` `enhance` (about 225-250): code header bar and Copy, heading copy-link buttons (decisions 6, 7), call `enhanceMath(root)` (decision 5; new function in `rich.ts`, one `await import` pair, nothing imported without `.math`). Check: `pnpm run check`.
- [x] 3.3 `src/ui/doc.css` (tokens about 1-48; `article blockquote` about 150-156; `.frontmatter` about 163-177): alert cards with the board's colours for both themes as variables, label, `mark`, footnotes, `fm-chips`, "all properties" table, `.code-block`/`.code-head`/`.code-copy`, `.heading-copy`, `.math`, `.math-error`. Extend `test/theme.test.ts` with the 4.5:1 pins for the card text and label colours. Check: `pnpm run check`.
- [x] 3.4 `src/ui/shell.css` end of file: `@media print` (decision 8). Check: `pnpm run check`.

## 4. End to end

- [x] 4.1 Create `e2e/fixtures/parity/` (a document with every rendering, one without math) and `e2e/render-parity.spec.ts`: renderings in both themes, AA contrast of the cards, copy buttons with clipboard permissions, KaTeX request listener (none without math, some with), invalid math note, print emulation from dark, screenshots `e2e/screenshots/render-parity-{light,dark}.png`. Check: scoped `ui` step of `ship-check.sh`.
- [x] 4.2 Confirm `e2e/scale-10k.spec.ts` and `e2e/render.spec.ts` still pass; run the full checks (`ship-check.sh`).
