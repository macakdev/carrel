import { useEffect, useState } from "preact/hooks";
import { apiUrl } from "./api.js";
import { changedPaths } from "./changed.js";
import { changedStore } from "./changed-store.js";
import { onChange, onFolders } from "./live.js";

export interface FolderInfo {
  id: string;
  name: string;
  /** The path with the home folder written as `~`. */
  path: string;
  /** The key of what this browser keeps about the folder. */
  rootId: string;
}

/** The folders the server holds (`/api/folders`), refetched when one is added or removed. */
export function useFolders(): FolderInfo[] {
  const [list, setList] = useState<FolderInfo[]>([]);
  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/folders")
        .then((r) => r.json() as Promise<{ folders: FolderInfo[] }>)
        .then((b) => alive && setList(b.folders))
        .catch(() => {});
    void load();
    const off = onFolders(() => void load());
    return () => {
      alive = false;
      off();
    };
  }, []);
  return list;
}

/** Sends one of the two actions (AD-38); the header proves the request comes from this page. */
async function act(url: string): Promise<boolean> {
  try {
    return (await fetch(url, { method: "POST", headers: { "x-carrel": "1" } })).ok;
  } catch {
    return false;
  }
}

/** Takes a folder out of the running server; its files stay. */
export const removeFolder = (id: string): Promise<boolean> =>
  act(`/api/folders/${encodeURIComponent(id)}/remove`);

/** Ends the Carrel process. */
export const stopCarrel = (): Promise<boolean> => act("/api/session/stop");

/** The command that serves the folders again, with the characters a shell would read escaped. */
export function startCommand(paths: string[]): string {
  return ["carrel", ...paths.map((p) => p.replace(/[\s'"()&$`;|<>*?!#\\[\]{}]/g, "\\$&"))].join(
    " ",
  );
}

/** How many docs of each folder changed since this browser read them (folder id to count). */
export function useChangedCounts(folders: FolderInfo[], enabled: boolean): Map<string, number> {
  const [counts, setCounts] = useState<Map<string, number>>(new Map());
  const key = folders.map((f) => f.id).join("\n");
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const load = async () => {
      const next = new Map<string, number>();
      for (const f of folders) {
        try {
          const t = (await (await fetch(apiUrl("tree", f.id))).json()) as {
            rootId?: string;
            paths: string[];
            mtimes?: number[];
          };
          if (!t.rootId) continue;
          const seen = await changedStore().seen(t.rootId);
          next.set(f.id, changedPaths(t.paths, t.mtimes ?? [], seen).size);
        } catch {
          // a folder that does not answer shows no count
        }
      }
      if (alive) setCounts(next);
    };
    void load();
    const offChange = onChange(() => void load());
    const offStore = changedStore().subscribe(() => void load());
    return () => {
      alive = false;
      offChange();
      offStore();
    };
  }, [key, enabled]);
  return counts;
}

/** Up to two letters for the tile: the first letters of the first two words, else the first two characters. */
export function initials(name: string): string {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const text =
    words.length >= 2
      ? `${words[0]?.[0] ?? ""}${words[1]?.[0] ?? ""}`
      : (words[0] ?? name).slice(0, 2);
  return text.toUpperCase();
}
