# Proposal: doc-links

## Why

R-006 asks that Markdown links between docs work in place and that broken ones are marked. `render-markdown` renders links as plain `<a href>` with the author's raw target, so a click on `[x](file.md#sec)` makes the browser request `/dir/file.md` as a page load (a full reload, no anchor handling) and a link to a missing file looks like any other. This change serves the three R-006 criteria it owns: "A link [text](file.md#sec) opens in place at the anchor", "A missing target is marked broken (icon and text, not only colour) and does not navigate" and "External links open in a new tab". AD-04 puts link rewriting on the server in one place; AD-03 means the rewriting must stay inside the sanitizer's allowlist and the path jail.

## What Changes

- `src/core/links.ts` (new): `resolveLink(docPath, href)` classifies a Markdown link target as `external`, `internal` (root-relative document path plus anchor) or `outside` (leaves the root, absolute, or malformed), building on the parse in `src/core/doc-index.ts` (`parseDoc`, `resolveHref`).
- `src/core/render.ts`: `renderMarkdown` takes an optional `exists(path)` predicate. A markdown-it core rule rewrites internal links to the in-app route `/<path>#<anchor>`; a link whose target is not an existing Markdown document (or that leaves the root) is rendered as an inert `span.broken-link` with a warning icon, the visible text `(broken link)` and a `title`; `a` elements to `http(s)` get `target="_blank"` and `rel="noopener noreferrer"`. The sanitizer allowlist grows by exactly those attributes and classes.
- `src/server/routes/doc.ts`: collects the link targets of the requested document with the core parse, checks each against the served folder through the path jail, and passes the result to the render.
- UI: `src/ui/router.ts` carries a hash; `src/ui/Doc.tsx` handles clicks on internal links in place (no reload, history entry kept) and scrolls to the anchor after the document loads and on Back/Forward; `src/ui/doc.css` styles the broken marker.
- Tests: unit tests for the resolver and the render rewriting, a doc-API test for existence checks, an e2e on a link fixture (anchor open, broken marker inert, external link attributes) with a screenshot of a broken link.

## Out of scope

- ID references (R-NNN, AD-NN as links).
- Linked from (incoming links panel).
- Wiki links (`[[page]]`).

## Capabilities

### New Capabilities

- `doc-links`: link classification and resolution, server-side rewriting to in-app routes, the broken marker, external link attributes and in-place navigation to an anchor.

### Modified Capabilities

None. The `render-markdown` sanitizer requirement keeps its tag, scheme and handler rules; the two new attributes on `a` are covered by the new capability.

## Impact

- Requirements: R-006 (all three criteria).
- Decisions: AD-03 (the existence check uses the path jail; no new URL scheme is allowed), AD-04 (rewriting on the server).
- Boards: none (no board). The marker follows design Principles: not colour alone, keyboard reachable, platform conventions.
- Code: new `src/core/links.ts`; changed `src/core/render.ts`, `src/server/routes/doc.ts`, `src/ui/{router.ts,Doc.tsx,doc.css}`; `test/`, `e2e/`, `e2e/fixtures/links/`. `product/` is not touched.
- Verification: V1 (Vitest on the resolver, Playwright), V2 (screenshot of a broken link).
