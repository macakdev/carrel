import type { Token } from "markdown-it";

// R-013, AD-11: `R-`, `AD-`, `UC-`, `D-` plus digits, standing alone.
const ID = "(?:R|AD|UC|D)-\\d+";
const ID_ANYWHERE = new RegExp(`(?<![\\w-])${ID}(?!\\w)`);
const ID_START = new RegExp(`^${ID}(?!\\w)`);
const LEADING = /^\s*(?:\[[ xX]\]\s+)?/;

/** Where an ID is defined: the root-relative document and the element id inside it. */
export interface IdTarget {
  path: string;
  anchor: string;
}
export interface IdDef {
  id: string;
  anchor: string;
  /** Index of the `heading_open` or `list_item_open` token. */
  index: number;
  /** Index of the inline token that holds the defining text. */
  inline: number;
  kind: "heading" | "item";
}
export interface IdHit {
  child: number;
  start: number;
  end: number;
  id: string;
}

/** Cheap pre-check: does this source contain anything that looks like an ID? */
export function hasId(src: string): boolean {
  return ID_ANYWHERE.test(src);
}

function inlineText(token: Token | undefined): string {
  if (!token) return "";
  if (!token.children) return token.content;
  let s = "";
  for (const c of token.children) if (c.type === "text" || c.type === "code_inline") s += c.content;
  return s;
}

/**
 * The definitions of a parsed document: headings and list items whose text begins with an ID.
 * `nextHeadingId` is called for every heading in order so the anchors equal the ones the render writes.
 */
export function findDefs(tokens: Token[], nextHeadingId: (text: string) => string): IdDef[] {
  const defs: IdDef[] = [];
  const items = new Map<string, number>();
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i] as Token;
    if (t.type === "heading_open") {
      const inline = tokens[i + 1] as Token;
      const anchor = nextHeadingId(inline.content);
      const m = ID_START.exec(inlineText(inline).trimStart());
      if (m) defs.push({ id: m[0], anchor, index: i, inline: i + 1, kind: "heading" });
    } else if (
      t.type === "list_item_open" &&
      tokens[i + 1]?.type === "paragraph_open" &&
      tokens[i + 2]?.type === "inline"
    ) {
      const text = inlineText(tokens[i + 2]).replace(LEADING, "");
      const m = ID_START.exec(text);
      if (!m) continue;
      const base = `id-${m[0].toLowerCase()}`;
      const n = items.get(base);
      items.set(base, (n ?? 0) + 1);
      defs.push({
        id: m[0],
        anchor: n === undefined ? base : `${base}-${n}`,
        index: i,
        inline: i + 2,
        kind: "item",
      });
    }
  }
  return defs;
}

/**
 * ID references in the children of an inline token: text outside code and outside links.
 * With `skipLeading`, the ID that opens the text (the definition itself) is not a reference.
 */
export function scanInline(children: Token[] | null, skipLeading = false): IdHit[] {
  const hits: IdHit[] = [];
  if (!children) return hits;
  let depth = 0;
  let first = skipLeading;
  for (let i = 0; i < children.length; i++) {
    const c = children[i] as Token;
    if (c.type === "link_open") depth++;
    else if (c.type === "link_close") depth--;
    else if (depth === 0 && (c.type === "text" || c.type === "code_inline")) {
      const lead = first ? (LEADING.exec(c.content)?.[0].length ?? 0) : -1;
      first = false;
      if (c.type !== "text") continue;
      const re = new RegExp(ID_ANYWHERE.source, "g");
      for (let m = re.exec(c.content); m; m = re.exec(c.content)) {
        if (m.index === lead) continue;
        hits.push({ child: i, start: m.index, end: m.index + m[0].length, id: m[0] });
      }
    }
  }
  return hits;
}
