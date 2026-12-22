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
  /** Stops serving a folder; false when it is unknown or the last one. Its files are not touched. */
  remove(id: string): boolean;
  /** Builds the watcher and the indexes of a root once. */
  open(id: string): Promise<OpenRoot | undefined>;
  /** Called for each watcher batch of any opened root. */
  onBatch(listener: (id: string, batch: Batch) => void | Promise<void>): () => void;
  /** Called when a root is added or removed. */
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
  /** Per opened root: stops its watcher. */
  const closers = new Map<string, () => Promise<void>>();

  function remove(id: string): boolean {
    const i = roots.findIndex((r) => r.id === id);
    if (i < 0 || roots.length === 1) return false;
    roots.splice(i, 1);
    const opening = opened.get(id);
    const stop = closers.get(id);
    opened.delete(id);
    closers.delete(id);
    attached.delete(id);
    // A root still opening is closed once it is open: a watcher closed earlier may never be ready.
    if (opening && stop) void opening.catch(() => {}).then(stop);
    for (const l of [...changeListeners]) l();
    return true;
  }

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
        let off = () => {};
        closers.set(id, async () => {
          off();
          await watcher.close().catch(() => {});
        });
        await watcher.ready;
        const ids = createIdIndex(root.path, undefined, watcher);
        const search = createSearchIndex(root.path, watcher);
        off = watcher.subscribe(async (batch) => {
          for (const l of [...batchListeners]) await l(id, batch);
        });
        return { base: root.path, watcher, ids, search };
      })();
      opened.set(id, p);
    }
    return p;
  }

  return {
    add,
    remove,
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
      await Promise.all([...closers.values()].map((stop) => stop()));
    },
  };
}
