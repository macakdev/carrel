# Tasks

Per-task check: `pnpm run check` (ship.ci_task) plus the command named in the task. Full `pnpm run ci` once after the last task. Line ranges are hints and shift after earlier edits.

## 1. Sanitizer and render

- [x] 1.1 Add `sanitize-html` (dependencies) and `@types/sanitize-html` (devDependencies) in `package.json`, versions pinned after reading current docs via Context7; run `pnpm install`. Check: `pnpm run typecheck`.
- [x] 1.2 In `src/core/render.ts` replace the `md` instance (`html: false`) by `html: true`, add the local core rules `headingIds` (after `inline`; slug and per-render dedupe) and `taskLists` (list items starting with `[ ] ` or `[x] `), the `splitFrontmatter(src)` function and the `frontmatterHtml` builder (escaped `pre` in a closed `details.frontmatter`), the `SANITIZE` options object with the comment naming `sanitize-html` and why, and `renderMarkdown(src, docPath?)` composing split, render, sanitize, prepend. Check: `test/render.test.ts` for tables, task list, slug, repeated slug, frontmatter, unclosed frontmatter, `<script>`, `onclick`, `javascript:`, `style` attribute, `iframe`, `<input type="text">`.
- [x] 1.3 In the same file add the `transformTags.img` function (image rewriting to `/api/asset?path=`, as in design decision 7). Check: `test/render.test.ts` for relative, nested document folder, `..` escape, remote, protocol-relative, `onerror`.
- [x] 1.4 In `test/render.test.ts` replace "escapes raw HTML" by the script-removed test (own commit, see Agent decisions).

## 2. Server

- [x] 2.1 Create `src/server/jail.ts` exporting `resolveInside(base, path)` with the checks now inline in `docRoute` (`src/server/routes/doc.ts`, about lines 20-36); change `docRoute` to call it, keep its Markdown extension check and error strings, and pass `path` to `renderMarkdown(src, path)`. Check: `test/doc-api.test.ts` unchanged and green, plus one case with an image.
- [x] 2.2 Create `src/server/routes/asset.ts` exporting `assetRoute(root)` (design decision 9) and register it in `src/server/routes/index.ts` (`createRoutes`). Check: `test/asset-api.test.ts` (svg and png type and bytes, `..`, absolute, NUL, `.md`, ignored directory, missing, headers, symlink leaving the folder).

## 3. UI and browser check

- [x] 3.1 Create `src/ui/doc.css` (muted `.frontmatter`, table borders, `img` max width, task list marker) and import it in `src/ui/main.tsx`; update the comment in `src/ui/Doc.tsx` (the string is sanitized on the server). Check: `pnpm exec vite build` and `grep -c "https\?://" dist/ui/index.html` is 0.
- [x] 3.2 Create the fixture `e2e/fixtures/rendered/README.md` and `e2e/fixtures/rendered/img/logo.svg`, and `e2e/render.spec.ts` (design decision 11) writing `e2e/screenshots/render-markdown.png`. Check: `pnpm run build && pnpm run e2e`.

## 4. Close

- [x] 4.1 Run `pnpm run ci` once; record the first-doc median and the `sanitize-html` version in `design.md` Measured values; write Evidence in `design.md`.
