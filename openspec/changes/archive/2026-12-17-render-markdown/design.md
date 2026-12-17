# Design: render-markdown

## Context

See proposal.md (Why). After `open-first-doc`, `src/core/render.ts` holds a markdown-it instance with `html: false`; `src/server/routes/doc.ts` does the path jail inline (NUL, absolute, outside root, extension, ignored directory, `realpath` recheck) and calls `renderMarkdown(src)`; `routes/index.ts` has `createRoutes({ root })`; `Doc.tsx` inserts the HTML with `dangerouslySetInnerHTML`. The Reader.Main board shows the document column; its styling and theme are `render-rich`.

Gates: G2 (`sanitize-html` is "a named sanitizer", on the allowed list; `@types/sanitize-html` is its dev type package; nothing else is added: tables are part of markdown-it, task lists and heading ids are small local rules), G3 (the fixture is written for the test, no real docs), G5 (no network: remote images lose their `src`; no write into the served folder).

## Goals / Non-Goals

**Goals:** a render that is safe by construction, shows tables, task lists, heading ids and quiet frontmatter, and an asset route for images in the folder.

**Non-Goals:** highlighting, Mermaid, theming, document links, a hostile corpus.

## Decisions

1. **Sanitizer: `sanitize-html` (2.x).** Chosen after reading its current docs (Context7, `/apostrophecms/sanitize-html`): it runs on Node without a DOM (the server renders, AD-04), has an explicit allowlist model (`allowedTags`, `allowedAttributes`, `allowedSchemes`, `allowedSchemesByTag`), discards `script`/`style` by default and filters `style` attributes. Its dependencies (htmlparser2, postcss, a few small ones) are a cost the owner can see in the lockfile. Alternatives: DOMPurify (needs jsdom or a DOM on the server, far heavier); a hand-written filter (never for security). The reason is recorded in a comment above the options in `render.ts`.
2. **Pipeline** (`renderMarkdown(src, docPath?)`): split frontmatter off the source; `markdown-it` with `html: true`, `linkify: false` and the two local rules; `sanitizeHtml(rendered, OPTIONS)`; prepend the frontmatter `<details>` after sanitizing (its text is escaped by our own code, so it never passes through user HTML). `docPath` (root-relative path of the document, optional so unit tests need none) is used for image rewriting.
3. **Frontmatter**: a source starting with `---` followed by a newline, and a later line that is exactly `---`, gives the block between them. No YAML parsing (nothing is read from it). Rendered as `<details class="frontmatter"><summary>Frontmatter</summary><pre>escaped text</pre></details>`, closed by default; muted in `doc.css` (smaller text, secondary color, no heading size). An unclosed `---` is not frontmatter (it stays a thematic break).
4. **Heading ids**: a markdown-it core rule runs after `inline`; for each `heading_open` it reads the following inline token's text content, builds the slug (lower case, `[^\p{L}\p{N}]+` replaced by `-`, trimmed), dedupes with a per-render counter map and sets `id`. The sanitizer allows `id` on `h1`-`h6` only (not on other tags, so a raw `<a id="x">` cannot clobber DOM names).
5. **Task lists**: a core rule after `inline` finds a `list_item_open` whose first inline child text starts with `[ ] ` or `[x] ` (also `[X]`), strips that prefix and inserts an `html_inline` token `<input type="checkbox" disabled>` (with `checked` for x). The sanitizer allows `input` with `type`, `checked`, `disabled` only, and `exclusiveFilter` drops any `input` whose type is not `checkbox`. A raw `<input>` in a document therefore can only be a disabled-or-not checkbox with no name or value; accepted.
6. **Sanitizer options**: tags = the library defaults plus `img`, `input`, `details`, `summary`, `del`, `ins`. Attributes: `a: href, title`; `img: src, alt, title, width, height`; `h1`-`h6: id`; `input: type, checked, disabled`; `details: class`; `code: class` (the `language-x` of fences); `td`, `th`: `align`. `allowedSchemes: http, https, mailto, tel`; `allowProtocolRelative: false`; `allowedSchemesByTag.img: []` so no `img` keeps a scheme URL; `disallowedTagsMode: discard` and `nonTextTags` default so `script` and `style` bodies are dropped. Link behaviour (target, rel, rewriting) is left to `doc-links`.
7. **Images**: `transformTags.img` runs in the sanitizer: if `src` is empty, has a scheme (`^[a-z][a-z0-9+.-]*:`) or starts with `//` or `\`, remove `src`; otherwise `posix.normalize(posix.join(posix.dirname(docPath), decodedSrc))`, and when it starts with `..` or is absolute remove `src`; else set `src` to `/api/asset?path=` + `encodeURIComponent(resolved)`. Without `docPath` the document is taken to be at the root. Fragment and query parts of the source URL are dropped. Alternative: let the browser load relative URLs against the page; rejected, the page URL is not the file path and AD-03 wants the jail on every file read.
8. **Path jail helper** (`src/server/jail.ts`, `resolveInside(base, path): Promise<{ ok: true; real: string; rel: string } | { ok: false; status: 400 | 404; error: string }>`): the checks now inline in `doc.ts` (NUL, absolute, `resolve` under base, ignored directory segments, `realpath` of the file, `realpath` recheck against the real base). `doc.ts` keeps its Markdown-extension check and error strings (`bad path`, `outside root`, `ignored`, `not found`), now by calling the helper; behaviour and tests of `/api/doc` do not change. `asset.ts` calls the same helper.
9. **Asset route** (`src/server/routes/asset.ts`, `assetRoute(root)`, registered in `routes/index.ts` as `routes.route("/asset", assetRoute(opts.root))`): `GET /` with `path`; extension allowlist `png jpg jpeg gif webp avif svg` mapped to MIME types, else 400 `not an image`; `readFile` of the real path; headers `content-type`, `x-content-type-options: nosniff`, `content-security-policy: sandbox` (an SVG opened directly cannot run script; as an `<img>` scripts never run anyway), `cache-control: no-store` (no in-memory cache, AD-05). Reads only; no write.
10. **UI**: `Doc.tsx` keeps `dangerouslySetInnerHTML` (now the string is sanitized on the server; the comment says so); `src/ui/doc.css` is imported in `main.tsx`: `.frontmatter` muted, `table` collapsed borders, `img` `max-width: 100%`. Nothing about theme or measure (R-004 criteria for `render-rich`). The existing screenshot test `start.spec.ts` stays as is.
11. **Tests**: `test/render.test.ts` is rewritten (table, task list, slug, repeated slug, frontmatter, unclosed frontmatter, script/onclick/`javascript:`/`style` attribute/`iframe` removed, `<img onerror>` handler removed, image rewriting relative/nested/`..`/remote/protocol-relative, checkbox-only inputs); `test/asset-api.test.ts` (served svg and png type, 400 for `..`, absolute, NUL, `.md`, ignored dir; 404 missing; headers; a symlink that leaves the folder is refused); `test/doc-api.test.ts` gets one case that a document with an image returns the rewritten `src`. `e2e/render.spec.ts` serves `e2e/fixtures/rendered/` (`README.md` with frontmatter, table, task list, a raw `<script>window.__pwned = 1</script>`, an `<img onerror>` and `![logo](img/logo.svg)`; `img/logo.svg`), asserts the scenarios of "Fixture in Chromium", asserts `snapshot` unchanged and writes `e2e/screenshots/render-markdown.png`.

## Risks / Trade-offs

- [`sanitize-html` pulls postcss and htmlparser2 into the runtime] -> accepted for the safety; this is the named dependency the gate allows; bundle size is unaffected (server only). Measured install size goes to Measured values.
- [Sanitizing every render costs time] -> the first-doc timing e2e (2 s, 200 small files) still guards it; the number goes to Measured values.
- [A sanitizer allowlist that is too tight hides legitimate HTML in docs] -> `discard` mode keeps the text of dropped tags; the allowlist can grow in `render-rich`.
- [Raw `input` checkboxes and heading ids] -> limited as in decisions 4 and 5; the full hostile corpus is `read-only-security`.

## Migration Plan

None. Rollback is reverting the commit; `product/` is untouched.

## Agent decisions

- `sanitize-html` over DOMPurify: no DOM on the server, allowlist API. Alternative: DOMPurify with jsdom; rejected, heavier.
- Task lists and heading ids as small local markdown-it rules, not `markdown-it-anchor`/`markdown-it-task-lists`. Alternative: the plugins; rejected, each is a new dependency (G2) for about 30 lines.
- Frontmatter is shown as raw text in a closed `details`, not parsed. Alternative: a YAML parser and a key/value table; rejected, a new dependency and the brief asks only for collapsed and muted.
- Remote and protocol-relative images lose their `src` (G5, no network at render). Alternative: allow `https` images; rejected, a request to a third party when a doc is opened.
- SVG is on the image allowlist, served with `CSP: sandbox` and `nosniff`. Alternative: leave SVG out; rejected, SVG is the common format for diagrams and logos in docs.
- The existing test "escapes raw HTML" is replaced by "removes script elements": the behaviour it pinned (escaping) is deliberately superseded by the named sanitizer (`html: true` plus sanitize), and the replacement tests are stricter (no script element, no handler attributes). Recorded in its own commit.
- The shared path jail is extracted from `doc.ts` into `src/server/jail.ts` so both routes use one implementation (AD-03). Alternative: copy the checks; rejected, two jails drift.
- `test/doc-api.test.ts` assertions `<h1>Hello</h1>` became `>Hello</h1>`: headings now carry an `id`, the behaviour is unchanged. Alternative: none, the markup changed by design.
- `src/ui/env.d.ts` (`vite/client` types) added so `import "./doc.css"` type-checks; no dependency. The fixture README was formatted by Biome (a blank line inside the frontmatter block, which the split accepts).
- Fixture image is an SVG text file (`Write` cannot make binary files and an SVG renders as `<img>` in Chromium with a nonzero `naturalWidth`); PNG type is covered by a unit test with bytes written by the test.
- Release-age: the review rejected the `minimumReleaseAgeExclude` entries. `sanitize-html` is pinned to 2.18.2 (published 2026-11-11, the newest release that passes the default check together with launder at a mature version; 2.19.0 and launder 1.7.3 were published 2026-12-16 and fail it). `pnpm-workspace.yaml` is deleted and the lockfile regenerated with `pnpm clean --lockfile` + `pnpm install`. The sanitizer tests and `pnpm run ci` pass. Alternative: keep the exclusion; rejected by the user.
- Sanitizer allowlist narrowed with `allowedClasses`: `details` may carry only `frontmatter`, `code` only `language-*`. Heading `id` is left as is (the local rule generates ids; an author id on a heading is harmless without scripting).

## Measured values

- First-doc timing (e2e, 200 files, median of 5): 148 ms (181, 151, 148, 146, 135), limit 2000 ms, with the sanitizer in the path.
- `sanitize-html` 2.18.2 pinned exactly; its dependencies (launder, postcss, htmlparser2 and others) install under pnpm's default release-age check with no exclusion and no `pnpm-workspace.yaml`.

## Evidence

- e2e/screenshots/render-markdown.png: fixture doc, frontmatter collapsed and muted, bordered table, two disabled checkboxes (second checked), SVG logo displayed, no script effect; matches Reader.Main for the document column (theme and measure are render-rich).

## Verification

## For CLAUDE.md

Render is `renderMarkdown(src, docPath)` in `src/core/render.ts`: markdown-it with `html: true`, then `sanitize-html` (allowlist in the file); render output always passes the sanitizer. Images go through `/api/asset`; both routes use `resolveInside` in `src/server/jail.ts`.

## Requirement mapping (R-004)

- "GFM tables, task lists and quiet frontmatter (collapsed, muted) render": requirements GFM tables and task lists, Quiet frontmatter, Heading ids (with the fixture in the browser).
- "Scripts in raw HTML never run (named sanitizer); images inside the folder are served": requirements Named sanitizer, Image sources, Asset route, Fixture document in the browser.

## Cost

- forecast: M · sonnet · visible · $4.00 · 14.0M tok (pooled n=14)
- actual: $1.84 · 4.8M tok · wave · sonnet×3 · workers 3 · reviewers 2 · calls 75 · end ctx 88k
- variance: -54 % (under)
- category: rework
- reason: A reviewer blocker on a release-age exclusion for the new sanitizer sent the change back for a third worker, but the base cost was still far below the pooled priors.
