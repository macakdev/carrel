# Design: id-references

## Context

See proposal.md (Why). Existing: `src/core/render.ts` (`renderMarkdown(src, docPath, { exists })`: markdown-it `html: true`, core rules `heading_ids`, `task_lists`, `doc_links`, then `sanitize-html` with an allowlist), `src/core/doc-index.ts` (`parseDoc` with its own `html: false` markdown-it; `buildDocIndex` with `links.outgoing/incoming/ids`, where `ids` today maps `R-`/`AD-` text found anywhere in the source to the documents mentioning it), `src/core/links.ts` (`resolveLink`), `src/server/routes/doc.ts`, `src/core/scan.ts` (`scan(base)` lists Markdown paths in tree order). Nothing in the server calls `buildDocIndex` yet. Headings get ids from `slug` with a `-N` suffix for duplicates inside `heading_ids`. No board; Design Principle 5 (not colour alone) applies to the unresolved marker.

Gates: G2 no new dependency; G3 the owner's real docs are not read (the fixture is a product-style copy written for the test); G5 no network, no write into the served folder; G7 not triggered (no board).

## Goals / Non-Goals

**Goals:** IDs in text link to their definition; unresolved and ambiguous IDs are marked; ID references are edges in the backlink index so Linked from can use them.

**Non-Goals:** other ID schemes, wiki links, the Linked from UI, live invalidation (live reload owns it), IDs inside raw HTML blocks or table cells' definitions (a definition is a heading or list item only).

## Decisions

1. **`src/core/anchors.ts`** (new, small) holds `slug(text)` and `makeSlugger()` (the dedupe counter) moved out of `render.ts`, and `splitFrontmatter` moved there and re-exported from `render.ts`. Both `render.ts` and `doc-index.ts` need identical heading ids, and `doc-index.ts` cannot import `render.ts` (`render` -> `links` -> `doc-index` would be a cycle). `parseDoc` now parses the body without frontmatter, which also fixes a frontmatter `---` being read as a setext heading.
2. **`src/core/id-refs.ts`** (new): `ID_RE = /(?<![\w-])(?:R|AD|UC|D)-\d+(?![\w])/g`, `findDefs(tokens, slugger)` and `refsOf(inlineChildren)`. `findDefs` walks block tokens: a `heading_open` whose inline text (text and code children concatenated, leading whitespace trimmed) starts with an ID defines it with the heading's slug; a `list_item_open` whose first inline starts with an ID defines it with the anchor `id-<id lowercased>` (a repeat inside one document gets `-1`, `-2`). `refsOf` scans `text` children only, skipping everything between `link_open` and `link_close`, so code spans, fences, link text and images never count; the leading ID of a definition is excluded by offset. Alternative: a regex over the source as `parseDoc` does today; rejected, the brief says "not inside code".
3. **`parseDoc`** returns `defs: { id, anchor }[]` and `ids` (referenced IDs, de-duplicated) in `DocInfo`. `buildDocIndex` adds `defs: Map<id, { path, anchor }[]>` (tree order = the order of `paths`), edges for resolved references (all candidates when ambiguous, none when unresolved, none to the document itself), `links.ids` from `ids` as before but now from the token scan and with `UC`/`D`, and `unresolvedIds`. `links.ts` gets `resolveId(index, id)` returning `{ kind: "resolved" | "ambiguous" | "unresolved", defs }`, which the render and the index both use through a plain `(id) => Def[]` function, so the render stays pure and synchronous.
4. **Render**: a core rule `id_refs` after `inline` (and after `heading_ids`), working on `text` children of non-heading blocks outside links (same walk as `refsOf`). It splits the text token around each ID and inserts `html_inline` tokens, escaped with `md.utils.escapeHtml`. Resolved: `<a href="/path#anchor">ID</a>` through the same `encodePath`; unresolved: `<span class="broken-link" title="Unresolved ID: ID">` + `⚠ ID` + `<span class="broken-note"> (unresolved ID)</span></span>`; ambiguous: `<span class="id-ambiguous" title="Defined in several places: p1, p2">ID <span class="id-candidates">(<a>p1</a>, <a>p2</a>)</span></span>`. The same rule sets `id` on the defining `list_item_open` (`attrSet`). The rule does nothing when no resolver is passed, so existing callers and tests do not change.
5. **Sanitizer**: `li: ["id"]` and `allowedClasses.span` gets `id-ambiguous`, `id-candidates`. The in-place click handler already catches `a[href^="/"]`, so ID links open in place with no UI change; the scroll effect finds the `li` by id.
6. **Server index** (`src/server/id-index.ts`): `createIdIndex(base)` returns `get(): Promise<DocIndex>`. It calls `scan(base)` and `buildDocIndex(base, paths)`, caches the promise and drops it after 5 seconds, so a burst of document views shares one build and an edited definition shows within seconds. `docRoute` calls it only when `ID_RE` matches the requested source (cheap pre-check), and a failed build degrades to "no IDs resolved" (no resolver, the text stays plain) rather than an error. Alternative: build at startup; rejected, it would sit on the 2 s to first document path for a 10,000-file folder, and most documents have no IDs. Cost for a document with IDs: one index build, measured in `## Measured values` on the 10,000-file fixture (a one-off cost per five seconds).
7. **CSS**: `.id-ambiguous` gets a dotted underline and `.id-candidates` a smaller font, no colour dependence; the unresolved marker reuses `.broken-link` and `.broken-note`.
8. **Tests.** `test/id-refs.test.ts` (pattern table, definitions, references), `test/doc-index.test.ts` extended (defs, edges, `ids`, `unresolvedIds`), `test/render.test.ts` extended (resolved, unresolved, ambiguous, code, heading, own definition, no resolver), `test/doc-api.test.ts` extended (cross-document resolution, no build without an ID, folder unchanged), `test/doc-index-scale.test.ts` stays and gets a measured line for the ID index; `e2e/id-references.spec.ts` on `e2e/fixtures/ids/` (a product-style folder: `Requirements.md` with `### R-013 ...` headings and checklist, `Decisions.md` with `### AD-11 ...` and a decision list, a `Tracker.md` that cites both plus an unknown ID, a duplicated definition), screenshot `e2e/screenshots/id-references.png`.
9. **No new dependency.** G2 does not trigger.

## Risks / Trade-offs

- [The server index costs one scan and one read of every document the first time a document with IDs opens, then every five seconds at most] -> measured on the 10,000-file fixture; if it is too slow the later `live-reload` change replaces the TTL with watcher invalidation.
- [Prose mentions of an ID that is defined nowhere (for example `D-1` as a label) get a warning marker] -> that is the criterion ("unresolved IDs are marked like broken links"); the marker is quiet (dashed, grey).
- [Definitions in tables are not found] -> out of scope by the brief (heading or list item); a table row ID shows as unresolved only if nothing else defines it.
- [`li id` from raw HTML is now allowed] -> same trust level as heading ids already allowed from raw HTML; sanitizer still strips handlers and scripts (hostile corpus test stays green).

## Migration Plan

None. Rollback is reverting the commit; `product/` is untouched.

## Agent decisions

- A list-item definition gets the anchor `id-<lowercased id>` set by the render (the sanitizer allows `id` on `li`). Alternative: link to the nearest preceding heading; rejected, it does not point at the item.
- Ambiguous IDs are shown as plain text plus candidate links, not as one link. Alternative: link to the first candidate; rejected, it hides the ambiguity.
- A reference inside a heading is left as plain text. Alternative: link it; rejected, headings are also the outline and the definition site, and a nested link in a heading adds noise.
- Table cells count as text for references (they are inline text) but not as definitions.
- Index freshness is a five second TTL, not a file watcher. Alternative: chokidar now; rejected, that is `live-reload`.
- `parseDoc` strips frontmatter before parsing so heading anchors match the render.
- A list item that begins with inline code (`` - `R-013` ... ``) defines the ID, like a bold-led one: leading emphasis and code marks are ignored for "begins with". A prose list item that merely starts with an ID ("R-999 is defined nowhere") is a definition too; the fixture words such items differently.
- References inside headings are neither linked nor counted in the index (only the defining ID of a heading matters there). Table cells are references.
- A resolved ID whose only definition is in the same document links to its anchor there and adds no index edge.

## Measured values

- `scan` + `parseDoc` + index (now including definitions and ID references) of the 10,000-file fixture: 1154, 1138, 1104, 1082, 1134 ms, median 1134 ms (target 2 s, `test/doc-index-scale.test.ts`). This is also the cost of the server's lazy ID index, paid by the first document that contains an ID and then at most once per five seconds.

## Verification

Nothing the owner verifies after archive for this change beyond the standing Protocol verifications (Linked from on a real `product/` folder is checked when `linked-from` ships).

## For CLAUDE.md

IDs (`R-`, `AD-`, `UC-`, `D-` plus digits) are found by `src/core/id-refs.ts`; `buildDocIndex` holds the definition index and the ID edges; the doc route builds it lazily through `src/server/id-index.ts` (5 s cache) and `renderMarkdown(..., { ids })` rewrites references in the `id_refs` rule.

## Evidence

- e2e/screenshots/id-references.png: README of the product-style fixture; R-013, AD-11, UC-01 and D-04 are blue links, R-999 carries the warning icon, grey dashed text and "(unresolved ID)", R-001 is dotted with both candidate links, the code span `R-013` is plain (no board; Design Principle 5, not colour alone).

## Requirement mapping

| R criterion | Owner | Requirement in this change |
| --- | --- | --- |
| R-013: An ID found in doc text is a link to its definition (heading or list item beginning with the ID) | `id-references` | "ID detection and definitions", "IDs link to their definition", "Index scope on the server" |
| R-013: Unresolved IDs are marked like broken links; ambiguous IDs name the candidates | `id-references` | "Unresolved and ambiguous IDs" |
| R-013: IDs count in Linked from | `id-references` | "IDs count in the backlink index" |
| AD-11: IDs resolve to the defining heading or list item and count in Linked from | `id-references` | all of the above |
| AD-03: read-only, sanitised HTML | `id-references` | "IDs link to their definition" (sanitizer allowlist), "Index scope on the server" (read only) |

## Cost

- forecast: M · sonnet · inline · $2.50 · 9.8M tok (priors)
- actual: $1.55 · 6.0M tok · inline · sonnet×1 · workers 0 · reviewers 0 · calls 48 · end ctx 156k
- variance: -38 % (under)
- category: estimate
- reason: The prior for an M change was high; the work fit one pass with two small test fixes and no gates or rework.
