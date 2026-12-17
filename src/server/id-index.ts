import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  assembleIndex,
  buildDocIndex,
  type DocIndex,
  type DocInfo,
  parseDoc,
} from "../core/doc-index.js";
import { scan } from "../core/scan.js";
import type { Batch, Watcher } from "./watch/watcher.js";

const TTL_MS = 5000;

function byCodeUnit(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Tree order of root-relative paths, as `scan` gives them: subfolders first, then files, by code unit. */
export function treeOrder(paths: Iterable<string>): string[] {
  interface Dir {
    dirs: Map<string, Dir>;
    files: string[];
  }
  const root: Dir = { dirs: new Map(), files: [] };
  for (const p of paths) {
    const parts = p.split("/");
    let d = root;
    for (const part of parts.slice(0, -1)) {
      let next = d.dirs.get(part);
      if (!next) {
        next = { dirs: new Map(), files: [] };
        d.dirs.set(part, next);
      }
      d = next;
    }
    d.files.push(parts[parts.length - 1] as string);
  }
  const out: string[] = [];
  const walk = (d: Dir, prefix: string): void => {
    for (const name of [...d.dirs.keys()].sort(byCodeUnit))
      walk(d.dirs.get(name) as Dir, `${prefix}${name}/`);
    for (const f of d.files.sort(byCodeUnit)) out.push(prefix + f);
  };
  walk(root, "");
  return out;
}

export interface IdIndex {
  get(): Promise<DocIndex>;
}

/**
 * Lazy, in-memory index of the served folder for ID references (R-013) and Linked from (R-007).
 * Without a watcher the first `get` scans and reads every Markdown document and later calls share the
 * result for five seconds. With a watcher it is built once, never expires, and each batch of file
 * events re-reads only the files named in it (AD-05, AD-21).
 */
export function createIdIndex(
  base: string,
  now: () => number = Date.now,
  watcher?: Watcher,
): IdIndex {
  if (watcher) return watchedIndex(base, watcher);
  let cached: { at: number; index: Promise<DocIndex> } | null = null;
  return {
    get() {
      if (cached && now() - cached.at < TTL_MS) return cached.index;
      const index = scan(base).then((paths) => buildDocIndex(base, paths));
      cached = { at: now(), index };
      index.catch(() => {
        if (cached?.index === index) cached = null;
      });
      return index;
    },
  };
}

function watchedIndex(base: string, watcher: Watcher): IdIndex {
  const docs = new Map<string, DocInfo>();
  let current: Promise<DocIndex> | null = null;
  let queue: Promise<void> = Promise.resolve();

  const assemble = (): DocIndex => assembleIndex(docs, treeOrder(docs.keys()));

  async function build(): Promise<DocIndex> {
    const paths = await scan(base);
    const full = await buildDocIndex(base, paths);
    for (const [p, d] of full.docs) docs.set(p, d);
    return full;
  }

  async function apply(batch: Batch): Promise<void> {
    if (!current) return;
    await current.catch(() => null);
    for (const p of batch.paths) {
      try {
        docs.set(p, parseDoc(p, await readFile(join(base, p), "utf8")));
      } catch {
        docs.delete(p);
      }
    }
    current = Promise.resolve(assemble());
  }

  // The index is patched before any other listener (the event stream) sees the batch.
  watcher.subscribe((batch) => {
    queue = queue.then(() => apply(batch));
    return queue;
  });

  return {
    get() {
      if (!current) {
        current = build();
        current.catch(() => {
          current = null;
          docs.clear();
        });
      }
      return queue.then(() => current as Promise<DocIndex>);
    },
  };
}
