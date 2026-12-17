# Tasks

Per-task check: `pnpm run check` (ship.ci_task) plus the command named in the task. Full `pnpm run ci` once after the last task. Line ranges are hints and shift after earlier edits.

## 1. Dependencies

- [x] 1.1 Add `shiki` and `mermaid` to `dependencies` in `package.json`; look up current docs with Context7 first. Pick the newest versions that pass pnpm's default release-age check (Mermaid 13.0.0 was published 2026-12-16 and likely fails; 12.4.1 is the candidate), pinned, no `minimumReleaseAgeExclude`, no `pnpm-workspace.yaml`; run `pnpm install`. If none passes, stop at G2. Check: `pnpm run typecheck`.

## 2. Theme and typography

- [x] 2.1 Rewrite `src/ui/doc.css` (whole file, 34 lines now): the `:root` tokens with light values from the board and a `prefers-color-scheme: dark` block, `color-scheme: light dark`, the `article` measure and typography (decision 7), code, `pre`, `blockquote`, headings, tables and images using the variables, `.diagram`, `.diagram-error`, and the `--sh-*` token variables. Check: `pnpm exec vite build`.
- [x] 2.2 Create `test/theme.test.ts` (decision 8): contrast at least 4.5 for text, muted, link and each `--sh-*` color on its background, light and dark. Check: `pnpm exec vitest run test/theme.test.ts`.

## 3. Highlighting and diagrams

- [x] 3.1 Create `src/ui/rich.ts`: `languageOf(className)` (aliases, `null` for unknown), the lazy Shiki highlighter (`createHighlighterCore`, JS engine, CSS-variables theme, per-language dynamic import) and `highlightBlock(code)`; keep the original text. Check: `test/rich.test.ts` for `languageOf` (`language-ts`, `language-typescript`, `language-nosuchlang`, no class, `language-mermaid`).
- [x] 3.2 In `src/ui/rich.ts` add the diagram path: `drawDiagram(pre, source)` with the lazy `import("mermaid")`, strict level, `parse` then `render`, the `figure.diagram`, the error note and the `finally` cleanup, plus `enhance(root)` that walks the blocks with per-block try/catch and the `matchMedia` redraw. Check: `pnpm run typecheck`; behaviour is in 4.2.
- [x] 3.3 In `Doc.tsx` (the `Doc` function, about lines 5-20) call `enhance` from a `useEffect` after the HTML renders; give the article a ref. Check: `pnpm exec vite build`; the build output has separate chunks and `index.html` has no `http` URL.

## 4. Browser check

- [x] 4.1 Create the fixture `e2e/fixtures/rich/README.md` (a `ts` fence, a `nosuchlang` fence, a valid `mermaid` flowchart, an invalid one, a long paragraph).
- [x] 4.2 Create `e2e/render-rich.spec.ts` (decision 9) for the scenarios in light and dark, the hosts, the measure, `snapshot` unchanged, screenshots `render-rich-light.png` and `render-rich-dark.png`. Check: `pnpm run build && pnpm run e2e`.

## 5. Close

- [x] 5.1 Run `pnpm run ci` once; record the dist size (main chunk, Shiki per-language, Mermaid) and first-doc median in `design.md` Measured values; write Evidence in `design.md` from the two screenshots against Reader.Main.
