import { readFile } from "node:fs/promises";
import { basename, join, posix } from "node:path";
import MarkdownIt, { type Token } from "markdown-it";
import { makeSlugger, splitFrontmatter } from "./anchors.js";
import { findDefs, type IdDef, type IdTarget, prefixOf, scanInline } from "./id-refs.js";

const md = new MarkdownIt({ html: false });
const MD_EXT = /\.(md|markdown)$/i;
/** A prefix is known when the folder defines at least this many distinct IDs with it (AD-26). */
export const PREFIX_MIN = 3;
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

export interface Heading {
  level: number;
  text: string;
}
export interface Link {
  target: string;
  anchor: string;
}
export interface DocInfo {
  path: string;
  title: string;
  headings: Heading[];
  links: Link[];
  /** IDs this document references (R-013): text outside code and links, not its own definitions. */
  ids: string[];
  /** Candidate definitions: a heading, list item or table-row first cell that begins with the ID. */
  defs: { id: string; anchor: string; kind: IdDef["kind"] }[];
}
export interface DocIndex {
  docs: Map<string, DocInfo>;
  links: {
    outgoing: Map<string, Set<string>>;
    incoming: Map<string, Set<string>>;
    /** ID -> documents that reference it. */
    ids: Map<string, Set<string>>;
  };
  /** ID -> where it is defined, in the order of the paths given to `buildDocIndex`. Known prefixes only (AD-26). */
  defs: Map<string, IdTarget[]>;
  /** Prefix -> number of distinct IDs the folder defines with it; known at 3 or more. */
  prefixes: Map<string, number>;
  /** Document -> its effective definitions (after the prefix threshold and the row rule). */
  docDefs: Map<string, { id: string; anchor: string }[]>;
  broken: number;
  /** Position of each document in the paths given to `buildDocIndex` (tree order). */
  order: Map<string, number>;
  /** References (one per document and ID) that no document defines. */
  unresolvedIds: number;
}

function inlineText(token: Token | undefined): string {
  if (!token) return "";
  if (!token.children) return token.content;
  let s = "";
  for (const c of token.children) if (c.type === "text" || c.type === "code_inline") s += c.content;
  return s;
}

/** Resolve a link against the document's folder; null for external links and links leaving the root. */
export function resolveHref(relPath: string, href: string | null): Link | null {
  if (!href || SCHEME.test(href) || href.startsWith("//")) return null;
  const hash = href.indexOf("#");
  const file = hash === -1 ? href : href.slice(0, hash);
  const anchor = hash === -1 ? "" : href.slice(hash + 1);
  if (!file) return { target: relPath, anchor };
  let decoded = file;
  try {
    decoded = decodeURI(file);
  } catch {
    // keep raw
  }
  const base = posix.dirname(relPath);
  const target = posix.normalize(posix.join(base === "." ? "" : base, decoded));
  if (target.startsWith("../") || target === ".." || posix.isAbsolute(target)) return null;
  return { target, anchor };
}

export function parseDoc(relPath: string, source: string): DocInfo {
  const tokens = md.parse(splitFrontmatter(source).body, {});
  let title: string | null = null;
  const headings: Heading[] = [];
  const links: Link[] = [];
  const defs = findDefs(tokens, makeSlugger());
  const defInlines = new Set(defs.map((d) => d.inline));
  const ids = new Set<string>();
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i] as Token;
    if (t.type === "heading_open") {
      const text = inlineText(tokens[i + 1]);
      const level = Number(t.tag.slice(1));
      if (level === 1 && title === null) title = text;
      headings.push({ level, text });
    } else if (t.type === "inline") {
      for (const c of t.children ?? []) {
        if (c.type !== "link_open") continue;
        const r = resolveHref(relPath, String(c.attrGet("href") ?? ""));
        if (r) links.push(r);
      }
      if (tokens[i - 1]?.type !== "heading_open")
        for (const h of scanInline(t.children, defInlines.has(i))) ids.add(h.id);
    }
  }
  if (title === null) title = basename(relPath).replace(MD_EXT, "");
  return {
    path: relPath,
    title,
    headings,
    links,
    ids: [...ids],
    defs: defs.map((d) => ({ id: d.id, anchor: d.anchor, kind: d.kind })),
  };
}

/** Reads and parses every document (bounded concurrency) and builds the link index. Memory only; no text kept. */
export async function buildDocIndex(
  root: string,
  paths: string[],
  opts: { concurrency?: number } = {},
): Promise<DocIndex> {
  const docs = new Map<string, DocInfo>();
  let next = 0;
  async function worker(): Promise<void> {
    while (next < paths.length) {
      const rel = paths[next++] as string;
      const source = await readFile(join(root, rel), "utf8");
      docs.set(rel, parseDoc(rel, source));
    }
  }
  const n = Math.min(opts.concurrency ?? 64, paths.length);
  await Promise.all(Array.from({ length: n }, worker));
  return assembleIndex(docs, paths);
}

/** Builds the link maps from parsed documents; no file reads. `paths` gives the tree order. */
export function assembleIndex(docs: Map<string, DocInfo>, paths: string[]): DocIndex {
  const outgoing = new Map<string, Set<string>>();
  const incoming = new Map<string, Set<string>>();
  const ids = new Map<string, Set<string>>();
  const defs = new Map<string, IdTarget[]>();
  const docDefs = new Map<string, { id: string; anchor: string }[]>();
  const prefixes = new Map<string, Set<string>>();
  const hasStrong = new Set<string>();
  let broken = 0;
  let unresolvedIds = 0;
  const add = (m: Map<string, Set<string>>, k: string, v: string) => {
    const s = m.get(k) ?? new Set<string>();
    m.set(k, s);
    s.add(v);
  };
  for (const doc of docs.values())
    for (const d of doc.defs) {
      add(prefixes, prefixOf(d.id), d.id);
      if (d.kind !== "row") hasStrong.add(d.id);
    }
  const known = (id: string) => (prefixes.get(prefixOf(id))?.size ?? 0) >= PREFIX_MIN;
  for (const p of paths) {
    const mine: { id: string; anchor: string }[] = [];
    docDefs.set(p, mine);
    for (const d of docs.get(p)?.defs ?? []) {
      if (!known(d.id) || (d.kind === "row" && hasStrong.has(d.id))) continue;
      const list = defs.get(d.id) ?? [];
      defs.set(d.id, list);
      list.push({ path: p, anchor: d.anchor });
      mine.push({ id: d.id, anchor: d.anchor });
    }
  }
  for (const doc of docs.values()) {
    const targets = new Set<string>();
    for (const l of doc.links) {
      if (l.target === doc.path) continue;
      if (!docs.has(l.target)) {
        broken++;
        continue;
      }
      targets.add(l.target);
    }
    for (const id of doc.ids) {
      if (!known(id)) continue;
      add(ids, id, doc.path);
      const where = defs.get(id);
      if (!where) unresolvedIds++;
      else for (const w of where) if (w.path !== doc.path) targets.add(w.path);
    }
    outgoing.set(doc.path, targets);
    for (const t of targets) add(incoming, t, doc.path);
  }
  const order = new Map(paths.map((p, i) => [p, i]));
  const counts = new Map([...prefixes].map(([k, v]) => [k, v.size]));
  return {
    docs,
    links: { outgoing, incoming, ids },
    defs,
    prefixes: counts,
    docDefs,
    broken,
    order,
    unresolvedIds,
  };
}
