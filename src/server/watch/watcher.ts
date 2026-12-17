import { relative, resolve, sep } from "node:path";
import { type FSWatcher, watch } from "chokidar";
import { isIgnoredDir, isMarkdown } from "../../core/scan.js";

/** What changed in one burst of file events. Paths are root-relative with `/`. */
export interface Batch {
  /** Markdown files written, created or removed, sorted. */
  paths: string[];
  changed: string[];
  added: string[];
  removed: string[];
  /** The set of files or folders changed: something was added or removed. */
  tree: boolean;
}

export interface Watcher {
  /** Resolves when the initial walk is done. */
  ready: Promise<void>;
  /** Called once per batch, in order; an async listener holds the next batch back. */
  subscribe(listener: (batch: Batch) => void | Promise<void>): () => void;
  close(): Promise<void>;
}

const BATCH_MS = 40;

/** The tree ignores hidden folders and `node_modules`; this mirrors `scan` for a path below the root. */
function ignoredBelow(parts: string[], isFile: boolean | undefined): boolean {
  const last = parts.length - 1;
  for (let i = 0; i < parts.length; i++) {
    const name = parts[i] as string;
    const isDirPart = i < last || isFile === false;
    if (isDirPart && isIgnoredDir(name)) return true;
  }
  if (isFile === true) return !isMarkdown(parts[last] ?? "");
  return false;
}

export interface WatcherOptions {
  /** How long events are collected before a batch is delivered. Default 40 ms. */
  batchMs?: number;
}

export function createWatcher(root: string, options: WatcherOptions = {}): Watcher {
  const batchMs = options.batchMs ?? BATCH_MS;
  const base = resolve(root);
  const rel = (p: string): string => relative(base, p).split(sep).join("/");
  const parts = (p: string): string[] => rel(p).split("/").filter(Boolean);

  const listeners = new Set<(b: Batch) => void | Promise<void>>();
  const kinds = new Map<string, "changed" | "added" | "removed">();
  let tree = false;
  let timer: NodeJS.Timeout | null = null;
  let chain: Promise<void> = Promise.resolve();
  let closed = false;

  function flush(): void {
    timer = null;
    const batch: Batch = { paths: [], changed: [], added: [], removed: [], tree };
    for (const [p, k] of kinds) batch[k].push(p);
    kinds.clear();
    tree = false;
    for (const l of [batch.changed, batch.added, batch.removed]) l.sort();
    batch.paths = [...batch.changed, ...batch.added, ...batch.removed].sort();
    if (batch.paths.length === 0 && !batch.tree) return;
    chain = chain.then(async () => {
      for (const l of listeners) {
        try {
          await l(batch);
        } catch {
          // a failing listener never stops the stream
        }
      }
    });
  }

  function note(path: string, kind: "changed" | "added" | "removed"): void {
    if (closed || ignoredBelow(parts(path), true)) return;
    const r = rel(path);
    const prev = kinds.get(r);
    // Removed then added (an editor saving by rename) is a change; added then removed is a removal.
    if (prev === "removed" && kind === "added") kinds.set(r, "changed");
    else if (prev === "added" && kind === "changed") kinds.set(r, "added");
    else kinds.set(r, kind);
    if (kind !== "changed") tree = true;
    timer ??= setTimeout(flush, batchMs);
  }

  const watcher: FSWatcher = watch(base, {
    ignoreInitial: true,
    followSymlinks: false,
    ignored: (path, stats) => ignoredBelow(parts(path), stats ? stats.isFile() : undefined),
  });
  watcher
    .on("add", (p) => note(p, "added"))
    .on("change", (p) => note(p, "changed"))
    .on("unlink", (p) => note(p, "removed"))
    .on("addDir", (p) => {
      if (rel(p) !== "") {
        tree = true;
        timer ??= setTimeout(flush, batchMs);
      }
    })
    .on("unlinkDir", () => {
      tree = true;
      timer ??= setTimeout(flush, batchMs);
    })
    .on("error", () => {
      // an unreadable path is skipped, never fatal
    });

  const ready = new Promise<void>((resolveReady) => {
    watcher.once("ready", () => resolveReady());
  });

  return {
    ready,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    async close() {
      closed = true;
      if (timer) clearTimeout(timer);
      listeners.clear();
      await watcher.close();
    },
  };
}
