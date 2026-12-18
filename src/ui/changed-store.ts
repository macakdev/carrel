/**
 * What this browser last read, per served folder (AD-29). Keyed by the folder's root id,
 * never by origin. IndexedDB, no size cap; a failing IndexedDB means no marks and no highlights.
 */

export interface Meta {
  /** Modification time (ms) of the doc when it was last opened. */
  mtime: number;
  /** When it was opened (ms). */
  at: number;
}

export interface SeenDoc {
  mtime: number;
  at: number;
  blocks: string[];
}

/** A tiny key-value surface; `list` returns what one root holds. */
export interface Backend {
  getMeta(root: string, path: string): Promise<Meta | undefined>;
  getText(root: string, path: string): Promise<string[] | undefined>;
  put(root: string, path: string, meta: Meta, blocks: string[]): Promise<void>;
  listMeta(root: string): Promise<Map<string, Meta>>;
}

export interface ChangedStore {
  /** Meta of every doc this browser opened in the folder. */
  seen(root: string): Promise<Map<string, Meta>>;
  read(root: string, path: string): Promise<SeenDoc | undefined>;
  write(root: string, path: string, rec: SeenDoc): Promise<void>;
  /**
   * The doc was opened: only the tree mark follows (`mtime`); the stored text and its time stay
   * until `write` (mark as read), so the highlights survive navigating away and a reload.
   */
  opened(root: string, path: string, mtime: number): Promise<void>;
  /** Called after each write. */
  subscribe(listener: () => void): () => void;
}

export function createChangedStore(backend: Backend): ChangedStore {
  const listeners = new Set<() => void>();
  return {
    async seen(root) {
      try {
        return await backend.listMeta(root);
      } catch {
        return new Map();
      }
    },
    async read(root, path) {
      try {
        const meta = await backend.getMeta(root, path);
        const blocks = await backend.getText(root, path);
        return meta && blocks ? { ...meta, blocks } : undefined;
      } catch {
        return undefined;
      }
    },
    async write(root, path, rec) {
      try {
        await backend.put(root, path, { mtime: rec.mtime, at: rec.at }, rec.blocks);
      } catch {
        return;
      }
      for (const l of [...listeners]) l();
    },
    async opened(root, path, mtime) {
      try {
        const meta = await backend.getMeta(root, path);
        const blocks = await backend.getText(root, path);
        if (!meta || !blocks) return;
        await backend.put(root, path, { ...meta, mtime }, blocks);
      } catch {
        return;
      }
      for (const l of [...listeners]) l();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

/** A backend in memory, for tests and as the fallback without IndexedDB. */
export function memoryBackend(): Backend {
  const meta = new Map<string, Meta>();
  const text = new Map<string, string[]>();
  const key = (root: string, path: string) => JSON.stringify([root, path]);
  return {
    async getMeta(root, path) {
      return meta.get(key(root, path));
    },
    async getText(root, path) {
      return text.get(key(root, path));
    },
    async put(root, path, m, blocks) {
      meta.set(key(root, path), m);
      text.set(key(root, path), blocks);
    },
    async listMeta(root) {
      const out = new Map<string, Meta>();
      for (const [k, v] of meta) {
        const [r, p] = JSON.parse(k) as [string, string];
        if (r === root) out.set(p, v);
      }
      return out;
    },
  };
}

const DB = "carrel-changed";

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export function idbBackend(): Backend {
  let db: Promise<IDBDatabase> | undefined;
  const open = (): Promise<IDBDatabase> => {
    db ??= new Promise((resolve, reject) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore("meta");
        r.result.createObjectStore("text");
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    return db;
  };
  return {
    async getMeta(root, path) {
      const d = await open();
      return req(d.transaction("meta").objectStore("meta").get([root, path]));
    },
    async getText(root, path) {
      const d = await open();
      const rec = (await req(d.transaction("text").objectStore("text").get([root, path]))) as
        | { blocks: string[] }
        | undefined;
      return rec?.blocks;
    },
    async put(root, path, meta, blocks) {
      const d = await open();
      const tx = d.transaction(["meta", "text"], "readwrite");
      tx.objectStore("meta").put(meta, [root, path]);
      tx.objectStore("text").put({ blocks }, [root, path]);
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
    },
    async listMeta(root) {
      const d = await open();
      const store = d.transaction("meta").objectStore("meta");
      // Keys are [root, path]: every path string sorts above [] and below the next array level.
      const range = IDBKeyRange.bound([root, ""], [root, "\uffff"]);
      const keys = (await req(store.getAllKeys(range))) as [string, string][];
      const values = (await req(store.getAll(range))) as Meta[];
      const out = new Map<string, Meta>();
      keys.forEach((k, i) => {
        out.set(k[1], values[i] as Meta);
      });
      return out;
    },
  };
}

let shared: ChangedStore | undefined;

/** The browser's store (IndexedDB when there is one). */
export function changedStore(): ChangedStore {
  shared ??= createChangedStore(typeof indexedDB === "undefined" ? memoryBackend() : idbBackend());
  return shared;
}
