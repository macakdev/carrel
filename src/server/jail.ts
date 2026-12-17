import { realpath } from "node:fs/promises";
import { isAbsolute, resolve, sep } from "node:path";
import { isIgnoredDir } from "../core/scan.js";

export type Inside =
  { ok: true; real: string; rel: string } | { ok: false; status: 400 | 404; error: string };

/** Path jail (AD-03): a root-relative `path` that stays inside `base`, outside ignored folders, after symlinks. */
export async function resolveInside(base: string, path: string): Promise<Inside> {
  if (path.includes("\0") || isAbsolute(path)) return { ok: false, status: 400, error: "bad path" };
  const root = resolve(base);
  const file = resolve(root, path);
  if (!file.startsWith(root + sep)) return { ok: false, status: 400, error: "outside root" };
  const segments = path.split(/[\\/]/);
  if (segments.slice(0, -1).some(isIgnoredDir)) return { ok: false, status: 400, error: "ignored" };
  let real: string;
  try {
    real = await realpath(file);
  } catch {
    return { ok: false, status: 404, error: "not found" };
  }
  const realBase = await realpath(root);
  if (!real.startsWith(realBase + sep)) return { ok: false, status: 400, error: "outside root" };
  return { ok: true, real, rel: segments.filter((s) => s !== "." && s !== "").join("/") };
}
