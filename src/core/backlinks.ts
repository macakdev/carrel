import MarkdownIt, { type Token } from "markdown-it";
import { makeSlugger, splitFrontmatter } from "./anchors.js";
import { resolveHref } from "./doc-index.js";
import { findDefs, scanInline } from "./id-refs.js";

const md = new MarkdownIt({ html: false });

/** Characters of text kept on each side of the reference. */
const SIDE = 60;

/** The line shown for one linking document (R-007): text before, the reference itself, text after. */
export interface Context {
  before: string;
  text: string;
  after: string;
}

/** Plain text of an inline token's children, with the offset of each child in it. */
function flatten(children: Token[]): { flat: string; at: number[] } {
  let flat = "";
  const at: number[] = [];
  for (const c of children) {
    at.push(flat.length);
    if (c.type === "text" || c.type === "code_inline") flat += c.content;
    else if (c.type === "softbreak" || c.type === "hardbreak") flat += " ";
  }
  at.push(flat.length);
  return { flat, at };
}

function tidy(s: string): string {
  return s.replace(/\s+/g, " ");
}

/**
 * Where the document `docPath` first refers to `target`: a Markdown link that resolves to it, or an ID
 * the target defines (`targetIds`), in the same places the index counts them. Null when none is found.
 */
export function contextOf(
  source: string,
  docPath: string,
  target: string,
  targetIds: ReadonlySet<string>,
): Context | null {
  const tokens = md.parse(splitFrontmatter(source).body, {});
  const defInlines = new Set(findDefs(tokens, makeSlugger()).map((d) => d.inline));
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i] as Token;
    const children = t.type === "inline" ? t.children : null;
    if (!children) continue;
    const { flat, at } = flatten(children);
    let best: { start: number; end: number } | null = null;
    const consider = (start: number, end: number) => {
      if (!best || start < best.start) best = { start, end };
    };
    for (let c = 0; c < children.length; c++) {
      const child = children[c] as Token;
      if (child.type !== "link_open") continue;
      const r = resolveHref(docPath, String(child.attrGet("href") ?? ""));
      if (!r || r.target !== target || r.target === docPath) continue;
      let close = c + 1;
      while (close < children.length && (children[close] as Token).type !== "link_close") close++;
      consider(at[c + 1] as number, at[close] as number);
    }
    if (tokens[i - 1]?.type !== "heading_open" && targetIds.size > 0) {
      for (const h of scanInline(children, defInlines.has(i))) {
        if (targetIds.has(h.id))
          consider((at[h.child] as number) + h.start, (at[h.child] as number) + h.end);
      }
    }
    if (!best) continue;
    const { start, end } = best as { start: number; end: number };
    const from = Math.max(0, start - SIDE);
    const to = Math.min(flat.length, end + SIDE);
    return {
      before: (from > 0 ? "…" : "") + tidy(flat.slice(from, start)).trimStart(),
      text: tidy(flat.slice(start, end)),
      after: tidy(flat.slice(end, to)).trimEnd() + (to < flat.length ? "…" : ""),
    };
  }
  return null;
}
