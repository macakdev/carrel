// Throwaway prototype of carrel's start path: scan, parse, link index and a
// MiniSearch index, plus the first doc and a one-file update. Read-only: it
// never writes into the scanned folder.
import fs from 'node:fs/promises';
import path from 'node:path';
import MarkdownIt from 'markdown-it';
import MiniSearch from 'minisearch';

export const md = new MarkdownIt();

const SKIP_DIRS = new Set(['node_modules', '.git']);
const MD_EXT = /\.(md|markdown)$/i;
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const ID_RE = /\b(?:R|AD)-\d+\b/g;
const byName = (a, b) => a.localeCompare(b, undefined, { numeric: true });

export const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// R-003 rules: .md/.markdown only; dot dirs, node_modules and .git skipped;
// folders first, then files, each by name. Returns the files in tree order
// (depth-first) as POSIX paths relative to root.
export async function scan(root) {
  let dirs = 0;
  async function walk(rel) {
    const entries = await fs.readdir(path.join(root, rel), { withFileTypes: true });
    const sub = [];
    const files = [];
    for (const e of entries) {
      if (e.name.startsWith('.')) continue;
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name)) sub.push(e.name);
      } else if (e.isFile() && MD_EXT.test(e.name)) files.push(e.name);
    }
    sub.sort(byName);
    files.sort(byName);
    dirs += sub.length;
    const nested = await Promise.all(sub.map((d) => walk(rel ? `${rel}/${d}` : d)));
    return [...nested.flat(), ...files.map((f) => (rel ? `${rel}/${f}` : f))];
  }
  const files = await walk('');
  return { files, dirs };
}

function inlineText(token) {
  if (!token.children) return token.content;
  let s = '';
  for (const c of token.children) if (c.type === 'text' || c.type === 'code_inline') s += c.content;
  return s;
}

// Resolve a link href against the doc's folder. Returns null for external
// links and for links that leave the root.
export function resolveHref(relPath, href) {
  if (!href || SCHEME.test(href) || href.startsWith('//')) return null;
  const hash = href.indexOf('#');
  const file = hash === -1 ? href : href.slice(0, hash);
  const anchor = hash === -1 ? '' : href.slice(hash + 1);
  if (!file) return { target: relPath, anchor };
  let decoded = file;
  try { decoded = decodeURI(file); } catch { /* keep raw */ }
  const base = path.posix.dirname(relPath);
  const target = path.posix.normalize(path.posix.join(base === '.' ? '' : base, decoded));
  if (target.startsWith('../') || target === '..' || path.posix.isAbsolute(target)) return null;
  return { target, anchor };
}

// One doc: title (first H1, else file name), headings with slugs, links,
// ID mentions and plain text for search. markdown-it parse() only, no render.
export function parseDoc(mdi, relPath, source) {
  const tokens = mdi.parse(source, {});
  let title = null;
  const headings = [];
  const links = [];
  let external = 0;
  const text = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type === 'heading_open') {
      const h = inlineText(tokens[i + 1]);
      const level = Number(t.tag.slice(1));
      if (level === 1 && title === null) title = h;
      headings.push({ level, text: h, slug: slugify(h) });
    } else if (t.type === 'inline') {
      text.push(inlineText(t));
      for (const c of t.children ?? []) {
        if (c.type !== 'link_open') continue;
        const r = resolveHref(relPath, c.attrGet('href'));
        if (r) links.push(r);
        else external++;
      }
    } else if (t.type === 'fence' || t.type === 'code_block') {
      text.push(t.content);
    }
  }
  if (title === null) title = path.posix.basename(relPath).replace(MD_EXT, '');
  const ids = [...new Set(source.match(ID_RE) ?? [])];
  return { path: relPath, title, headings, links, external, ids, text: text.join('\n') };
}

// Read every file (bounded concurrency) and parse it. parseCpuMs is the sum
// of time spent in parseDoc, to tell reading from parsing.
export async function parseAll(root, files, concurrency = 64) {
  const docs = new Map();
  let next = 0;
  let parseCpuMs = 0;
  let bytes = 0;
  async function worker() {
    while (next < files.length) {
      const rel = files[next++];
      const source = await fs.readFile(path.join(root, rel), 'utf8');
      bytes += source.length;
      const t = performance.now();
      docs.set(rel, parseDoc(md, rel, source));
      parseCpuMs += performance.now() - t;
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, files.length) }, worker));
  return { docs, parseCpuMs, bytes };
}

// Outgoing (doc -> targets) and incoming (target -> sources, "Linked from")
// maps over links between docs; broken = target is not a scanned doc. Also
// an ID map (ID -> docs that mention it) for Linked from by ID.
export function buildLinkIndex(docs) {
  const outgoing = new Map();
  const incoming = new Map();
  const ids = new Map();
  let internal = 0;
  let broken = 0;
  for (const doc of docs.values()) {
    const targets = new Set();
    for (const l of doc.links) {
      if (l.target === doc.path) continue;
      if (!docs.has(l.target)) { broken++; continue; }
      internal++;
      targets.add(l.target);
    }
    outgoing.set(doc.path, targets);
    for (const t of targets) {
      let s = incoming.get(t);
      if (!s) incoming.set(t, (s = new Set()));
      s.add(doc.path);
    }
    for (const id of doc.ids) {
      let s = ids.get(id);
      if (!s) ids.set(id, (s = new Set()));
      s.add(doc.path);
    }
  }
  return { outgoing, incoming, ids, internal, broken };
}

const searchDoc = (d) => ({
  id: d.path,
  path: d.path,
  title: d.title,
  headings: d.headings.map((h) => h.text).join('\n'),
  text: d.text,
});

export function buildSearch(docs) {
  const ms = new MiniSearch({
    fields: ['title', 'headings', 'text'],
    storeFields: ['title', 'path'],
    searchOptions: { boost: { title: 3, headings: 2 } },
  });
  ms.addAll([...docs.values()].map(searchDoc));
  return ms;
}

// The fixed query set: single terms, two terms, prefix, fuzzy, an ID, misses.
export const QUERIES = [
  { q: 'pipeline' },
  { q: 'snapshot' },
  { q: 'harbor' },
  { q: 'zephyr' },
  { q: 'render' },
  { q: 'cache cluster' },
  { q: 'release tracker' },
  { q: 'offline sync' },
  { q: 'search index', opts: { combineWith: 'AND' } },
  { q: 'protocol session', opts: { combineWith: 'AND' } },
  { q: 'pip', opts: { prefix: true } },
  { q: 'sna', opts: { prefix: true } },
  { q: 'wor', opts: { prefix: true } },
  { q: 'pipelne', opts: { fuzzy: 0.2 } },
  { q: 'snapshto', opts: { fuzzy: 0.2 } },
  { q: 'manifets', opts: { fuzzy: 0.2 } },
  { q: 'AD-05' },
  { q: 'R-003' },
  { q: 'nonexistentterm' },
  { q: 'qu', opts: { prefix: true, fuzzy: 0.2 } },
];

// Re-index one changed doc: re-parse, swap its outgoing links in the link
// index, discard + add it in MiniSearch. state = { docs, links, search }.
export function updateOne(state, relPath, source) {
  const doc = parseDoc(md, relPath, source);
  const { docs, links, search } = state;
  const old = links.outgoing.get(relPath) ?? new Set();
  for (const t of old) links.incoming.get(t)?.delete(relPath);
  const targets = new Set(doc.links.map((l) => l.target).filter((t) => t !== relPath && docs.has(t)));
  links.outgoing.set(relPath, targets);
  for (const t of targets) {
    let s = links.incoming.get(t);
    if (!s) links.incoming.set(t, (s = new Set()));
    s.add(relPath);
  }
  const prev = docs.get(relPath);
  for (const id of prev?.ids ?? []) links.ids.get(id)?.delete(relPath);
  for (const id of doc.ids) {
    let s = links.ids.get(id);
    if (!s) links.ids.set(id, (s = new Set()));
    s.add(relPath);
  }
  docs.set(relPath, doc);
  if (prev) search.discard(relPath);
  search.add(searchDoc(doc));
  return doc;
}

// The first doc in tree order, read and rendered to HTML, without waiting
// for the rest of the folder.
export async function firstDoc(root, files) {
  const rel = files[0];
  const source = await fs.readFile(path.join(root, rel), 'utf8');
  const html = md.render(source);
  return { path: rel, htmlLength: html.length };
}
