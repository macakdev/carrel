import { posix } from "node:path";
import MarkdownIt from "markdown-it";
import { full as emoji } from "markdown-it-emoji";
import footnote from "markdown-it-footnote";
import sanitizeHtml from "sanitize-html";
import { parse as parseYaml } from "yaml";
import { makeSlugger, splitFrontmatter } from "./anchors.js";
import { findDefs, type IdTarget, scanInline } from "./id-refs.js";
import { resolveLink } from "./links.js";
import { alertsPlugin, markPlugin, mathPlugin } from "./render-extras.js";

// Raw HTML is allowed into markdown-it and then cleaned by `sanitize-html`
// (AD-03, AD-04). Chosen because it runs on Node without a DOM (the server
// renders), has an explicit allowlist API and drops script/style bodies.
// Never return render output that skipped this step.
const SANITIZE: sanitizeHtml.IOptions = {
  allowedTags: [
    ...sanitizeHtml.defaults.allowedTags,
    "img",
    "input",
    "details",
    "summary",
    "del",
    "ins",
    "sup",
    "section",
    "mark",
  ],
  allowedAttributes: {
    a: ["href", "title", "target", "rel", "class"],
    span: ["class", "title"],
    div: ["class", "role"],
    sup: ["id", "class"],
    section: ["class"],
    ol: ["class"],
    hr: ["class"],
    img: ["src", "alt", "title", "width", "height"],
    h1: ["id"],
    h2: ["id"],
    h3: ["id"],
    h4: ["id"],
    h5: ["id"],
    h6: ["id"],
    li: ["id", "class"],
    tr: ["id"],
    input: ["type", "checked", "disabled"],
    details: ["class"],
    code: ["class"],
    td: ["align"],
    th: ["align"],
  },
  allowedClasses: {
    details: ["frontmatter"],
    code: ["language-*"],
    span: [
      "broken-link",
      "broken-note",
      "id-ambiguous",
      "id-candidates",
      "markdown-alert-title",
      "math",
      "math-inline",
      "math-display",
      "fm-chip",
      "fm-chip-status",
    ],
    div: [
      "markdown-alert",
      "markdown-alert-note",
      "markdown-alert-tip",
      "markdown-alert-important",
      "markdown-alert-warning",
      "markdown-alert-caution",
      "markdown-alert-body",
      "math",
      "math-display",
      "fm-chips",
    ],
    a: ["footnote-backref"],
    sup: ["footnote-ref"],
    li: ["footnote-item"],
    ol: ["footnotes-list"],
    section: ["footnotes"],
    hr: ["footnotes-sep"],
  },
  allowedSchemes: ["http", "https", "mailto", "tel"],
  allowedSchemesByTag: { img: [] },
  allowProtocolRelative: false,
  disallowedTagsMode: "discard",
  exclusiveFilter: (frame) => frame.tag === "input" && frame.attribs.type !== "checkbox",
};

type Token = ReturnType<InstanceType<typeof MarkdownIt>["parse"]>[number];

export { splitFrontmatter };

const md = new MarkdownIt({ html: true, linkify: true });
// Only text that carries a scheme becomes a link; "example.com" and plain e-mail addresses stay text.
md.linkify.set({ fuzzyLink: false, fuzzyEmail: false, fuzzyIP: false });

md.use(alertsPlugin).use(markPlugin).use(mathPlugin).use(footnote).use(emoji, { shortcuts: {} });
// The id goes on the sup (not the link) so the back link can target it.
md.renderer.rules.footnote_ref = (tokens, idx, options, env, slf) => {
  const rules = slf.rules as Record<string, (...a: unknown[]) => string>;
  const id = String(rules.footnote_anchor_name?.(tokens, idx, options, env, slf));
  const caption = String(rules.footnote_caption?.(tokens, idx, options, env, slf));
  const sub = Number((tokens[idx] as Token).meta?.subId ?? 0);
  return `<sup class="footnote-ref" id="fnref${id}${sub > 0 ? `:${sub}` : ""}"><a href="#fn${id}">${caption}</a></sup>`;
};

md.core.ruler.after("inline", "heading_ids", (state) => {
  const next = makeSlugger();
  const tokens = state.tokens;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i] as Token;
    if (t.type !== "heading_open") continue;
    t.attrSet("id", next((tokens[i + 1] as Token).content));
  }
  return true;
});

md.core.ruler.after("inline", "task_lists", (state) => {
  const tokens = state.tokens;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i] as Token;
    if (t.type !== "list_item_open") continue;
    // list_item_open, paragraph_open, inline (tight lists hide the paragraph but keep the token)
    const inline = tokens[i + 2];
    if (inline?.type !== "inline" || !inline.children?.length) continue;
    const first = inline.children[0] as Token;
    const m = /^\[([ xX])\] /.exec(first.content);
    if (first.type !== "text" || !m) continue;
    first.content = first.content.slice(4);
    const box = new state.Token("html_inline", "", 0);
    box.content = `<input type="checkbox" disabled${m[1] === " " ? "" : " checked"}> `;
    inline.children.unshift(box);
  }
  return true;
});

type RenderEnv = {
  docPath?: string;
  exists?: (path: string) => boolean;
  ids?: (id: string) => IdTarget[] | null;
  folder?: string;
};

function encodePath(path: string, folder?: string): string {
  const parts = folder === undefined ? [] : [folder];
  return `/${[...parts, ...path.split("/")].map(encodeURIComponent).join("/")}`;
}

md.core.ruler.after("inline", "doc_links", (state) => {
  const env = state.env as RenderEnv;
  const docPath = env.docPath ?? "doc.md";
  for (const block of state.tokens) {
    if (block.type !== "inline" || !block.children) continue;
    const kids = block.children;
    for (let i = 0; i < kids.length; i++) {
      const open = kids[i] as Token;
      if (open.type !== "link_open") continue;
      const href = String(open.attrGet("href") ?? "");
      const r = resolveLink(docPath, href);
      if (r.kind === "external") continue;
      if (r.kind === "internal" && (env.exists?.(r.target) ?? true)) {
        open.attrSet("href", encodePath(r.target, env.folder) + (r.anchor ? `#${r.anchor}` : ""));
        continue;
      }
      const shown = r.kind === "internal" ? r.target : href;
      open.type = "html_inline";
      open.tag = "";
      open.nesting = 0;
      open.attrs = null;
      open.content = `<span class="broken-link" title="${md.utils.escapeHtml(`Broken link: ${shown}`)}">\u26a0 `;
      for (let j = i + 1; j < kids.length; j++) {
        const close = kids[j] as Token;
        if (close.type !== "link_close") continue;
        close.type = "html_inline";
        close.tag = "";
        close.nesting = 0;
        close.content = '<span class="broken-note"> (broken link)</span></span>';
        break;
      }
    }
  }
  return true;
});

function idMarkup(id: string, targets: IdTarget[], folder?: string): string {
  const link = (t: IdTarget, text: string) =>
    `<a href="${md.utils.escapeHtml(encodePath(t.path, folder) + (t.anchor ? `#${t.anchor}` : ""))}">${md.utils.escapeHtml(text)}</a>`;
  if (targets.length === 1) return link(targets[0] as IdTarget, id);
  if (targets.length === 0)
    return `<span class="broken-link" title="Unresolved ID: ${id}">\u26a0 ${id}<span class="broken-note"> (unresolved ID)</span></span>`;
  const where = targets.map((t) => `${t.path}#${t.anchor}`).join(", ");
  const list = targets.map((t) => link(t, t.path)).join(", ");
  return `<span class="id-ambiguous" title="${md.utils.escapeHtml(`Defined in several places: ${where}`)}">${id} <span class="id-candidates">(${list})</span></span>`;
}

// R-013: IDs in text link to the heading or list item that defines them. Runs only with a resolver.
md.core.ruler.after("inline", "id_refs", (state) => {
  const resolve = (state.env as RenderEnv).ids;
  if (!resolve) return true;
  const tokens = state.tokens;
  const defs = findDefs(tokens, makeSlugger());
  const defInlines = new Set(defs.map((d) => d.inline));
  const docPath = (state.env as RenderEnv).docPath;
  for (const d of defs) {
    if (d.kind === "heading") continue;
    const where = resolve(d.id);
    if (where?.some((t) => t.path === docPath && t.anchor === d.anchor))
      (tokens[d.index] as Token).attrSet("id", d.anchor);
  }
  for (let i = 0; i < tokens.length; i++) {
    const block = tokens[i] as Token;
    if (block.type !== "inline" || !block.children || tokens[i - 1]?.type === "heading_open")
      continue;
    const hits = scanInline(block.children, defInlines.has(i));
    if (hits.length === 0) continue;
    const out: Token[] = [];
    block.children.forEach((child, ci) => {
      const mine = hits.filter((h) => h.child === ci);
      if (mine.length === 0) {
        out.push(child);
        return;
      }
      let at = 0;
      const text = (s: string) => {
        if (s === "") return;
        const t = new state.Token("text", "", 0);
        t.content = s;
        out.push(t);
      };
      for (const h of mine) {
        text(child.content.slice(at, h.start));
        const m = new state.Token("html_inline", "", 0);
        const targets = resolve(h.id);
        if (targets === null) {
          text(child.content.slice(h.start, h.end));
        } else {
          m.content = idMarkup(h.id, targets, (state.env as RenderEnv).folder);
          out.push(m);
        }
        at = h.end;
      }
      text(child.content.slice(at));
    });
    block.children = out;
  }
  return true;
});

const MAX_CHIPS = 8;
const isScalar = (v: unknown): v is string | number | boolean =>
  typeof v === "string" || typeof v === "number" || typeof v === "boolean";

function rawFrontmatter(front: string): string {
  return `<details class="frontmatter"><summary>Frontmatter</summary><pre>${md.utils.escapeHtml(front)}</pre></details>\n`;
}

/** Chips under the title and an "all properties" table (AD-33); anything that is not a YAML mapping stays raw. */
function frontmatterHtml(front: string): string {
  let data: unknown;
  try {
    data = parseYaml(front);
  } catch {
    return rawFrontmatter(front);
  }
  if (data === null || typeof data !== "object" || Array.isArray(data))
    return rawFrontmatter(front);
  const esc = md.utils.escapeHtml;
  const chips: string[] = [];
  const rows: string[] = [];
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    const cell = Array.isArray(value)
      ? value.map((v) => (isScalar(v) ? String(v) : JSON.stringify(v))).join(", ")
      : isScalar(value)
        ? String(value)
        : value === null || value === undefined
          ? ""
          : JSON.stringify(value);
    rows.push(`<tr><th>${esc(key)}</th><td>${esc(cell)}</td></tr>`);
    if (Array.isArray(value)) {
      for (const v of value)
        if (isScalar(v)) chips.push(`<span class="fm-chip">${esc(String(v))}</span>`);
    } else if (isScalar(value)) {
      chips.push(
        key === "status"
          ? `<span class="fm-chip fm-chip-status">${esc(String(value))}</span>`
          : `<span class="fm-chip">${esc(key)}: ${esc(String(value))}</span>`,
      );
    }
  }
  const strip =
    chips.length > 0 ? `<div class="fm-chips">${chips.slice(0, MAX_CHIPS).join("")}</div>\n` : "";
  const table =
    rows.length > 0
      ? `<details class="frontmatter"><summary>all properties</summary><table><tbody>${rows.join("")}</tbody></table></details>\n`
      : "";
  return strip + table;
}

export interface OutlineEntry {
  level: number;
  text: string;
  id: string;
}

/** The h1-h4 headings of a document in order, with the ids `renderMarkdown` writes on them. */
export function outlineOf(src: string): OutlineEntry[] {
  const tokens = md.parse(splitFrontmatter(src).body, {});
  const out: OutlineEntry[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i] as Token;
    if (t.type !== "heading_open") continue;
    const level = Number(t.tag.slice(1));
    if (level > 4) continue;
    let text = "";
    for (const c of (tokens[i + 1] as Token).children ?? [])
      if (c.type === "text" || c.type === "code_inline") text += c.content;
    out.push({ level, text, id: String(t.attrGet("id") ?? "") });
  }
  return out;
}

function rewriteImage(src: string, docPath: string, folder?: string): string | null {
  if (
    src === "" ||
    /^[a-z][a-z0-9+.-]*:/i.test(src) ||
    src.startsWith("//") ||
    src.startsWith("\\")
  )
    return null;
  let decoded = src.replace(/[?#].*$/, "");
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    return null;
  }
  if (decoded === "" || decoded.includes("\0")) return null;
  const resolved = posix.normalize(posix.join(posix.dirname(docPath), decoded));
  if (resolved.startsWith("..") || posix.isAbsolute(resolved)) return null;
  return `/api/${folder === undefined ? "" : `${encodeURIComponent(folder)}/`}asset?path=${encodeURIComponent(resolved)}`;
}

/**
 * Render Markdown to sanitized HTML. `docPath` is the root-relative path of the document (for images and links).
 * `opts.exists` tells whether an internal link target is an existing Markdown document; absent means all exist.
 * `opts.ids` gives the definitions of an ID (R-013); absent means IDs stay plain text.
 */
export function renderMarkdown(
  src: string,
  docPath = "doc.md",
  opts: {
    exists?: (path: string) => boolean;
    ids?: (id: string) => IdTarget[] | null;
    /** The folder id: internal links, ID links and image URLs carry it (R-021). */
    folder?: string;
  } = {},
): string {
  const { front, body } = splitFrontmatter(src);
  const env: RenderEnv = { docPath, exists: opts.exists, ids: opts.ids, folder: opts.folder };
  const html = md.render(body, env);
  let joined = html;
  if (front !== null) {
    const block = frontmatterHtml(front);
    const h1 = /^\s*<h1\b[^>]*>[\s\S]*?<\/h1>\n?/.exec(html);
    joined = h1 ? h1[0] + block + html.slice(h1[0].length) : block + html;
  }
  return sanitizeHtml(joined, {
    ...SANITIZE,
    transformTags: {
      a: (tagName, attribs) => {
        const out: Record<string, string> = {};
        if (attribs.href !== undefined) out.href = attribs.href;
        if (attribs.title !== undefined) out.title = attribs.title;
        if (attribs.class !== undefined) out.class = attribs.class;
        if (/^https?:/i.test(attribs.href ?? "")) {
          out.target = "_blank";
          out.rel = "noopener noreferrer";
        }
        return { tagName, attribs: out };
      },
      img: (tagName, attribs) => {
        const out = { ...attribs };
        const next = rewriteImage(attribs.src ?? "", docPath, opts.folder);
        if (next === null) delete out.src;
        else out.src = next;
        return { tagName, attribs: out };
      },
    },
  });
}
