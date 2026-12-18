import { createHash } from "node:crypto";
import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { basename, resolve, sep } from "node:path";
import { createIdIndex, type IdIndex } from "./id-index.js";
import { createSearchIndex, type SearchIndex } from "./search-index.js";
import { type Batch, createWatcher, type Watcher } from "./watch/watcher.js";

/** A served folder. `id` is the first URL segment. */
export interface Root {
  id: string;
  name: string;
  /** Real path. */
  path: string;
  /** The path with the home folder written as `~`. */
  shortPath: string;
}

/** What is built for a root the first time somebody opens it. */
export interface OpenRoot {
  base: string;
  watcher: Watcher;
  ids: IdIndex;
  search: SearchIndex;
}

export interface Roots {
  /** Registers a folder; returns the existing root when its real path is already held. */
  add(path: string): Root;
  list(): Root[];
  get(id: string): Root | undefined;
  /** Builds the watcher and the indexes of a root once. */
  open(id: string): Promise<OpenRoot | undefined>;
  /** Called for each watcher batch of any opened root. */
  onBatch(listener: (id: string, batch: Batch) => void | Promise<void>): () => void;
  /** Called when a root is added. */
  onChange(listener: () => void): () => void;
  close(): Promise<void>;
}

/** The id the browser keys its reading history by: the real path, hashed (AD-29). */
export function rootIdOf(realPath: string): string {
  return createHash("sha256").update(realPath).digest("hex").slice(0, 16);
}

const RESERVED = new Set(["api", "assets"]);

export function shorten(path: string, home: string = homedir()): string {
  if (path === home) return "~";
  return path.startsWith(home + sep) ? `~${path.slice(home.length)}` : path;
}

/**
 * The folders one server holds (R-021, AD-30). Nothing is watched or indexed until `open(id)`.
 * `attach` hands a root an existing watcher (the single-folder form of `createApp`).
 */
export function createRoots(): Roots & { attach(path: string, watcher: Watcher): Root } {
  const roots: Root[] = [];
  const opened = new Map<string, Promise<OpenRoot>>();
  const attached = new Map<string, Watcher>();
  const batchListeners = new Set<(id: string, batch: Batch) => void | Promise<void>>();
  const changeListeners = new Set<() => void>();
  const unsubscribe: Array<() => void> = [];
  const watchers: Watcher[] = [];

  function add(path: string): Root {
    const real = realpathSync(resolve(path));
    const existing = roots.find((r) => r.path === real);
    if (existing) return existing;
    const name = basename(real) || "root";
    let id = name;
    for (let n = 2; RESERVED.has(id) || roots.some((r) => r.id === id); n++) id = `${name}-${n}`;
    const root: Root = { id, name, path: real, shortPath: shorten(real) };
    roots.push(root);
    for (const l of [...changeListeners]) l();
    return root;
  }

  function open(id: string): Promise<OpenRoot | undefined> {
    const root = roots.find((r) => r.id === id);
    if (!root) return Promise.resolve(undefined);
    let p = opened.get(id);
    if (!p) {
      p = (async () => {
        const watcher = attached.get(id) ?? createWatcher(root.path);
        watchers.push(watcher);
        await watcher.ready;
        const ids = createIdIndex(root.path, undefined, watcher);
        const search = createSearchIndex(root.path, watcher);
        unsubscribe.push(
          watcher.subscribe(async (batch) => {
            for (const l of [...batchListeners]) await l(id, batch);
          }),
        );
        return { base: root.path, watcher, ids, search };
      })();
      opened.set(id, p);
    }
    return p;
  }

  return {
    add,
    attach(path, watcher) {
      const root = add(path);
      attached.set(root.id, watcher);
      return root;
    },
    list: () => [...roots],
    get: (id) => roots.find((r) => r.id === id),
    open,
    onBatch(listener) {
      batchListeners.add(listener);
      return () => void batchListeners.delete(listener);
    },
    onChange(listener) {
      changeListeners.add(listener);
      return () => void changeListeners.delete(listener);
    },
    async close() {
      for (const off of unsubscribe) off();
      await Promise.all(watchers.map((w) => w.close().catch(() => {})));
    },
  };
}
