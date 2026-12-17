# Design: doc-links

## Context

See proposal.md (Why). Existing: `src/core/render.ts` (`renderMarkdown(src, docPath)`: markdown-it with `html: true`, core rules `heading_ids` and `task_lists`, then `sanitize-html` with an allowlist and a `transformTags.img` rewrite), `src/core/doc-index.ts` (`parseDoc` returns each doc's internal links via `resolveHref`; its own markdown-it instance with `html: false`), `src/server/jail.ts` (`resolveInside`), `src/server/routes/doc.ts`, `src/ui/{router.ts,Doc.tsx,Shell.tsx}` (history routing by `location.pathname`, `navigate(path)` without a hash, `Doc` fetches `/api/doc?path=`). Headings have ids (`heading_ids`), so an anchor is an element id. No board; Design Principles 3 (real `<a href>`, URL holds doc and heading) and 5 (broken links by icon and text, never colour alone) apply.

Gates: G2 no new dependency (Node `path`, markdown-it, sanitize-html, Preact only), G5 no network and no write into the served folder (existence is `stat` through the jail), G7 does not trigger (no board is named and the broken marker is specified by Principle 5 and R-006).

## Goals / Non-Goals

**Goals:** relative links open in place at their anchor, broken ones are marked and inert, external links open in a new tab, rewriting on the server in one place (AD-04).

**Non-Goals:** ID references, Linked from, wiki links, rewriting links written as raw HTML, checking that an anchor exists in the target, live updates of the broken state (live reload owns that).

## Decisions

1. **Resolver in `src/core/links.ts`.** `resolveLink(docPath, href)` returns `{ kind: "external" } | { kind: "internal", target, anchor } | { kind: "outside" }`. It reuses `resolveHref` from `doc-index.ts` for the path arithmetic (one implementation of "relative to the document's folder") and adds the classification `doc-index` does not need (`outside` versus `external`, backslash and NUL rejection, percent decoding of the anchor kept as written because heading ids are slugs). `resolveHref` returns `null` for both external and outside, so `resolveLink` tests the scheme first.
2. **Existence is decided in the route, not in the render.** The render stays pure and synchronous: `renderMarkdown(src, docPath, { exists })` where `exists(path)` is a `(path: string) => boolean`; absent means every internal target exists (existing callers and tests keep working). The doc route calls `parseDoc(rel, src)` (core parse, no render) to list the document's internal link targets, de-duplicates them, checks each with `resolveInside(base, target)` and `isMarkdown(target)` (the jail refuses ignored folders, symlinks leaving the root and `..`), and passes a `Set`-backed predicate. A document with 200 links costs 200 `realpath` calls; acceptable and off the 10,000-file start path (the tree and the first doc do not wait for it, and no scan of the folder is added).
3. **Rewriting is a markdown-it core rule (`doc_links`) after `inline`**, so it sees real Markdown links and not raw HTML. For each `link_open`: `resolveLink`; internal and existing -> `attrSet("href", "/" + encoded path + "#" + anchor)`; external `http(s)` -> left as is (the sanitizer step adds `target` and `rel`, so raw HTML links get the same treatment); broken -> the `link_open` token becomes an `html_inline` `<span class="broken-link" title="Broken link: …">` followed by the icon, and the matching `link_close` becomes `<span class="broken-note"> (broken link)</span></span>`. The icon is the text character `⚠` as plain text inside the span (`aria-hidden` is not in the allowlist); the visible words `(broken link)` carry the meaning for assistive technology. `title` is escaped with `md.utils.escapeHtml`. The matching close token is found by walking the children and counting nesting of `link_open`/`link_close`.
4. **Sanitizer allowlist.** `a`: `href`, `title`, `target`, `rel`; `span`: `class`, `title` with `allowedClasses.span = ["broken-link", "broken-note"]`. `transformTags.a`: attributes are rebuilt from `href` and `title` only; `http`/`https` href -> add `target="_blank"` and `rel="noopener noreferrer"`; anything else gets neither (an author's `target` is dropped). `allowedSchemes` is unchanged, so `javascript:` still dies; `mailto:` and `tel:` links stay plain.
5. **Raw HTML anchors** (`<a href="b.md">`) are not rewritten: they keep the author's relative `href`, and the in-place click handler (decision 6) does not match them because it only acts on hrefs the server wrote. Alternative: resolve them in the sanitizer's `transformTags.a`, which is synchronous and could use the same `exists`; rejected for this change because the brief's scope is Markdown links and the sanitizer does not know `docPath`'s link context for `<a>` children. Recorded as a non-goal.
6. **In-place click** (`Doc.tsx`): one delegated `onClick` on the `article`. It acts when `button === 0`, no modifier, not `defaultPrevented`, the nearest `a` has an `href` starting with `/` and no `target`, and the URL's origin is the page's. It calls `preventDefault()` and `navigate(path, hash)`. Same-document links (`/a.md#x` while `a.md` is open) only change the hash and scroll. Alternative: a click handler on each link by the server; rejected, the HTML is a string and one delegate is smaller (AD-04's "few dependencies in the browser").
7. **Router gets a hash.** `navigate(path, hash = "")` pushes `toHref(path) + (hash ? "#" + hash : "")`; `currentHash()` decodes `location.hash`. `replace` is unchanged. `Shell` still keys on `currentPath()`, so a hash-only change does not refetch.
8. **Scrolling.** `Doc` has a `useEffect` that depends on the loaded HTML and the router notification: after the document is in the DOM it calls `document.getElementById(currentHash())?.scrollIntoView()` (no smooth scrolling; `prefers-reduced-motion` has nothing to reduce) and does nothing when the hash is empty or the element is missing. A `popstate` subscription calls the same function so Back and Forward restore the position within one document; `Doc` gets a `hash` prop from `Shell`, which also subscribes to the router.
9. **CSS** (`doc.css`): `.broken-link` is `color: GrayText`, dashed bottom border (`text-decoration: underline dashed`) and `cursor: not-allowed`; `.broken-note` is smaller and keeps `font-style: italic`. The warning text character and the words carry the meaning, so colour is decoration. `article a:focus-visible` is not needed because the span is not focusable. Internal links keep the browser default link styling (the board's accent token arrives with the theme change).
10. **Tests.** `test/links.test.ts` (resolver table), `test/render.test.ts` extended for rewriting, the broken span, external attributes, `target` removal, `javascript:`; `test/doc-api.test.ts` extended for the existence check against a real temp folder (existing doc, missing doc, ignored folder, non-Markdown file, symlink out of root) and that the folder is unchanged; `e2e/doc-links.spec.ts` on `e2e/fixtures/links/` (a start page with an anchor link to a long second doc, a missing link, an external link, a link in a subfolder with `../`): click opens in place without a `load` event (a marker set on `window` survives), the heading is in the viewport, Back returns, the broken span click does nothing, the external link has the attributes, the fixture is byte-identical after the run, and the screenshot `e2e/screenshots/broken-link.png` of the broken link.
11. **No new dependency.** G2 does not trigger.

## Risks / Trade-offs

- [`realpath` per distinct link target on each doc request] -> bounded by the number of links in one document; if a document has thousands of links the route cost grows linearly, measured by the existing `/api/doc` tests only; a shared tree from live reload (AD-05) would replace it.
- [A target created or removed after the render shows stale state] -> a reload shows the truth; live reload is a later change.
- [The `⚠` is a text character, not an SVG] -> no markup the sanitizer would need to allow and it follows the font size; the words `(broken link)` remain the accessible text.
- [The delegate also catches links the author wrote as raw `/x` HTML] -> they navigate in place to `/x`, which is the same as the page route; harmless.

## Migration Plan

None. Rollback is reverting the commit; `product/` is untouched.

## Agent decisions

- Existence is checked in the doc route with the path jail and passed to the render as a predicate. Alternative: scan the folder per request and pass the path list; rejected, a 10,000-file scan per document view for a few links.
- A link to a file that exists but is not Markdown, and a link to a directory, count as broken. Alternative: leave them as ordinary links; rejected, the reader cannot open them in place and the browser would load a raw file route that does not exist.
- A missing anchor in an existing document does not mark the link broken. Alternative: check the anchor against the target's headings; rejected, R-006 names a missing target only and it needs a parse of the target document.
- The warning icon is a text character inside the span. Alternative: inline SVG; rejected, adds tags and attributes to the allowlist.
- Raw HTML anchors are not rewritten (see decision 5).
- The `doc_links` rule is the only place that decides broken versus open; the UI click handler is attached with `addEventListener` in an effect on the `article` (Biome's a11y rule rejects `onClick` on a non-interactive element; keyboard Enter on a link raises a click, so behaviour is the same).
- `renderMarkdown` without `opts.exists` treats every internal target as existing, so the render test for links outside the root still marks `outside` as broken.
- Whether `parseDoc`'s `resolveHref` stays as the shared path arithmetic or moves into `links.ts`: it stays and `links.ts` imports it, so `file-tree` tests keep passing untouched.

## Measured values

None (no time target in this change).

## Verification

Nothing the owner verifies after archive.

## For CLAUDE.md

Link rewriting is server-side: `src/server/routes/doc.ts` checks link targets with the path jail and `src/core/render.ts` (`doc_links` rule) rewrites them to `/<path>#<anchor>` or an inert `span.broken-link`; the UI only intercepts clicks in `src/ui/Doc.tsx`.

## Evidence

- e2e/screenshots/broken-link.png: start page with the broken link marked by warning icon, text and "(broken link)", dashed and grey, next to normal links (no board; Design Principle 5).

## Requirement mapping

| R criterion | Owner | Requirement in this change |
| --- | --- | --- |
| R-006: A link [text](file.md#sec) opens in place at the anchor | `doc-links` | "Link resolution", "Links open in place at the anchor" |
| R-006: A missing target is marked broken (icon and text, not only colour) and does not navigate | `doc-links` | "Broken links are marked and inert" |
| R-006: External links open in a new tab | `doc-links` | "External links open in a new tab" |
| AD-03: sanitised HTML, path jail | `doc-links` | "External links open in a new tab" (allowlist), "Broken links are marked and inert" (jail decides existence) |
| AD-04: rendering and link rewriting on the server | `doc-links` | "Links open in place at the anchor" |

## Cost

- forecast: M · sonnet · $0.88 · 2.3M tok (project n=5)
- actual: $1.07 · 2.9M tok · wave · sonnet×2 · workers 2 · reviewers 0 · calls 40 · end ctx 89k
- variance: +22 % (ok)
- category: –
- reason: –
