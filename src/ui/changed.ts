import type { Meta } from "./changed-store.js";

/**
 * The docs marked "changed since you last read it": opened before in this browser and
 * modified since. A doc never opened, or an empty store, marks nothing.
 */
export function changedPaths(
  paths: string[],
  mtimes: number[],
  seen: Map<string, Meta>,
): Set<string> {
  const out = new Set<string>();
  paths.forEach((p, i) => {
    const s = seen.get(p);
    const m = mtimes[i] ?? 0;
    if (s && m > s.mtime) out.add(p);
  });
  return out;
}
