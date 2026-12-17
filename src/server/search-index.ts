import { readFile } from "node:fs/promises";
import { join } from "node:path";
import MiniSearch from "minisearch";
import { scan } from "../core/scan.js";
import { extractSearchDoc, type SearchDoc } from "../core/search-doc.js";
import type { Batch, Watcher } from "./watch/watcher.js";

export type SearchKind = "file" | "heading" | "text";

export interface SearchResult {
  kind: SearchKind;
  path: string;
  title: string;
  /** Heading to open at; empty for a file result or text before the first heading. */
  heading: string;
  anchor: string;
  /** About 120 characters around the match for a text result, else empty. */
  context: string;
}

export interface SearchAnswer {
  results: SearchResult[];
  /** Number of indexed documents. */
  docs: number;
  /** Query time on the server. */
  ms: number;
}

export interface SearchIndex {
  /** Starts the background build (idempotent). */
  warm(): void;
  search(q: string): Promise<SearchAnswer>;
}

const LIMIT = 30;
const BATCH = 64;
const CONTEXT = 120;

function newMini(): MiniSearch {
  return new MiniSearch({
    idField: "path",
    fields: ["path", "title", "headings", "text"],
    searchOptions: {
      boost: { title: 3, headings: 2 },
      prefix: true,
      combineWith: "AND",
    },
  });
}

function entry(d: SearchDoc) {
  return {
    path: d.path,
    title: d.title,
    headings: d.sections
      .map((s) => s.heading)
      .filter(Boolean)
      .join("\n"),
    text: d.sections.map((s) => s.text).join("\n"),
  };
}

function contextAround(flat: string, at: number, len: number): string {
  const start = Math.max(0, Math.min(at, flat.length) - Math.floor(CONTEXT / 2));
  let s = flat.slice(start, start + Math.max(CONTEXT, len + 20)).trim();
  if (start > 0) s = `…${s}`;
  if (start + CONTEXT < flat.length) s = `${s}…`;
  return s;
}

function firstHit(text: string, terms: string[]): { at: number; len: number } | null {
  const low = text.toLowerCase();
  let best: { at: number; len: number } | null = null;
  for (const t of terms) {
    const at = low.indexOf(t);
    if (at !== -1 && (best === null || at < best.at)) best = { at, len: t.length };
  }
  return best;
}

function shape(doc: SearchDoc, terms: string[]): SearchResult {
  const base = { path: doc.path, title: doc.title };
  for (const s of doc.sections) {
    if (s.heading && firstHit(s.heading, terms))
      return { kind: "heading", ...base, heading: s.heading, anchor: s.anchor, context: "" };
  }
  for (const s of doc.sections) {
    const flat = s.text.replace(/\s+/g, " ");
    const hit = firstHit(flat, terms);
    if (hit)
      return {
        kind: "text",
        ...base,
        heading: s.heading,
        anchor: s.anchor,
        context: contextAround(flat, hit.at, hit.len),
      };
  }
  return { kind: "file", ...base, heading: "", anchor: "", context: "" };
}

/**
 * In-memory full-text index of the served folder (R-010, AD-05, AD-17). Nothing starts at creation:
 * `warm()` builds it in the background in chunks so requests are served between them, and a query
 * made before the build ends waits for it. With a watcher each batch re-reads only the files named
 * in it; without one the index stays as built.
 */
export function createSearchIndex(base: string, watcher?: Watcher): SearchIndex {
  const mini = newMini();
  const docs = new Map<string, SearchDoc>();
  let building: Promise<void> | null = null;
  let queue: Promise<void> = Promise.resolve();

  async function build(): Promise<void> {
    const paths = await scan(base);
    // Small batches with a turn of the event loop between them, so a request made meanwhile (the first
    // document, the tree, Linked from) is answered between batches instead of waiting for the whole build.
    for (let i = 0; i < paths.length; i += BATCH) {
      const part = await Promise.all(
        paths.slice(i, i + BATCH).map(async (rel) => {
          try {
            return extractSearchDoc(rel, await readFile(join(base, rel), "utf8"));
          } catch {
            return null; // unreadable file: not indexed
          }
        }),
      );
      for (const d of part) {
        if (d === null || docs.has(d.path)) continue;
        docs.set(d.path, d);
        mini.add(entry(d));
      }
      await new Promise<void>((r) => setImmediate(r));
    }
  }

  async function apply(batch: Batch): Promise<void> {
    if (!building) return;
    await building.catch(() => null);
    for (const p of batch.paths) {
      if (docs.has(p)) {
        mini.discard(p);
        docs.delete(p);
      }
      try {
        const d = extractSearchDoc(p, await readFile(join(base, p), "utf8"));
        docs.set(p, d);
        mini.add(entry(d));
      } catch {
        // removed or unreadable: stays out of the index
      }
    }
  }

  // The CLI always passes the watcher to `createApp`, so a running server follows file changes.
  watcher?.subscribe((batch) => {
    queue = queue.then(() => apply(batch));
    return queue;
  });

  function warm(): void {
    if (building) return;
    building = build();
    building.catch(() => {
      building = null;
      docs.clear();
      mini.removeAll();
    });
  }

  return {
    warm,
    async search(q) {
      warm();
      await (building as Promise<void>).catch(() => null);
      await queue;
      const t0 = performance.now();
      const query = q.trim().slice(0, 200);
      if (!query) return { results: [], docs: docs.size, ms: 0 };
      const results: SearchResult[] = [];
      for (const hit of mini.search(query).slice(0, LIMIT)) {
        const doc = docs.get(hit.id as string);
        if (!doc) continue;
        results.push(
          shape(
            doc,
            hit.terms.map((t: string) => t.toLowerCase()),
          ),
        );
      }
      return { results, docs: docs.size, ms: Math.round((performance.now() - t0) * 10) / 10 };
    },
  };
}
