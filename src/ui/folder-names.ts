import { useEffect, useState } from "preact/hooks";

/** Display names live in this browser only, one key per folder's root id (AD-39). */
const PREFIX = "carrel-folder-name:";
export const MAX_NAME = 60;

/** Names of this page; also holds them when local storage is unavailable. */
const memory = new Map<string, string>();
const listeners = new Set<() => void>();

/** The folder's display name, or its own name when it has none. */
export function displayName(rootId: string | undefined, own: string): string {
  if (!rootId) return own;
  try {
    return localStorage.getItem(PREFIX + rootId) || own;
  } catch {
    return memory.get(rootId) || own;
  }
}

/** Saves a display name; an empty one, or the folder's own name, removes it. */
export function renameFolder(rootId: string, own: string, name: string): void {
  const next = name.trim().slice(0, MAX_NAME);
  const reset = next === "" || next === own;
  if (reset) memory.delete(rootId);
  else memory.set(rootId, next);
  try {
    if (reset) localStorage.removeItem(PREFIX + rootId);
    else localStorage.setItem(PREFIX + rootId, next);
  } catch {
    // storage unavailable: the name lasts until the page is closed
  }
  for (const l of [...listeners]) l();
}

/** Re-renders the component when a folder is renamed here or in another tab. */
export function useFolderNames(): void {
  const [, bump] = useState(0);
  useEffect(() => {
    const changed = () => bump((n) => n + 1);
    const stored = (e: StorageEvent) => {
      if (e.key === null || e.key.startsWith(PREFIX)) changed();
    };
    listeners.add(changed);
    window.addEventListener("storage", stored);
    return () => {
      listeners.delete(changed);
      window.removeEventListener("storage", stored);
    };
  }, []);
}
