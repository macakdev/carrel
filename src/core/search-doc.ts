import { basename } from "node:path";
import MarkdownIt, { type Token } from "markdown-it";
import { makeSlugger, splitFrontmatter } from "./anchors.js";

const md = new MarkdownIt({ html: false });
const MD_EXT = /\.(md|markdown)$/i;

export interface SearchSection {
  /** Heading text; empty for the text before the first heading. */
  heading: string;
  /** Heading id as `renderMarkdown` writes it; empty for the first, heading-less section. */
  anchor: string;
  text: string;
}
export interface SearchDoc {
  path: string;
  title: string;
  sections: SearchSection[];
}

function inlineText(token: Token | undefined): string {
  if (!token) return "";
  if (!token.children) return token.content;
  let s = "";
  for (const c of token.children) {
    if (c.type === "text" || c.type === "code_inline") s += c.content;
    else if (c.type === "softbreak" || c.type === "hardbreak") s += " ";
  }
  return s;
}

/** Splits a document into sections (heading, anchor, text) for the search index. Code fences and HTML are skipped. */
export function extractSearchDoc(relPath: string, source: string): SearchDoc {
  const tokens = md.parse(splitFrontmatter(source).body, {});
  const slugger = makeSlugger();
  const sections: SearchSection[] = [{ heading: "", anchor: "", text: "" }];
  let title: string | null = null;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i] as Token;
    if (t.type === "heading_open") {
      const inline = tokens[i + 1];
      const heading = inlineText(inline);
      if (t.tag === "h1" && title === null) title = heading;
      sections.push({ heading, anchor: slugger(inline?.content ?? ""), text: "" });
      i += 2;
    } else if (t.type === "inline") {
      const cur = sections[sections.length - 1] as SearchSection;
      const text = inlineText(t);
      if (text) cur.text += cur.text ? ` ${text}` : text;
    }
  }
  if (sections[0]?.text === "" && sections.length > 1) sections.shift();
  return { path: relPath, title: title ?? basename(relPath).replace(MD_EXT, ""), sections };
}
