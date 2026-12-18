import { useEffect, useState } from "preact/hooks";
import { onFolders } from "./live.js";

export interface FolderInfo {
  id: string;
  name: string;
  /** The path with the home folder written as `~`. */
  path: string;
}

/** The folders the server holds (`/api/folders`), refetched when one is added. */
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

/** Up to two letters for the tile: the first letters of the first two words, else the first two characters. */
export function initials(name: string): string {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const text =
    words.length >= 2
      ? `${words[0]?.[0] ?? ""}${words[1]?.[0] ?? ""}`
      : (words[0] ?? name).slice(0, 2);
  return text.toUpperCase();
}
