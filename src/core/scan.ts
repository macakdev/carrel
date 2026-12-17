import { readdir } from "node:fs/promises";
import { join } from "node:path";

const MARKDOWN = /\.(md|markdown)$/i;

export function isIgnoredDir(name: string): boolean {
  return name.startsWith(".") || name === "node_modules";
}

export function isMarkdown(name: string): boolean {
  return MARKDOWN.test(name);
}

function byCodeUnit(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Root-relative `/` paths of the Markdown files: subfolders first, then files, each in code-unit order. */
export async function scan(root: string, rel = ""): Promise<string[]> {
  const entries = await readdir(join(root, rel), { withFileTypes: true });
  const dirs: string[] = [];
  const files: string[] = [];
  for (const e of entries) {
    if (e.isSymbolicLink()) continue;
    if (e.isDirectory()) {
      if (!isIgnoredDir(e.name)) dirs.push(e.name);
    } else if (e.isFile() && isMarkdown(e.name)) {
      files.push(e.name);
    }
  }
  dirs.sort(byCodeUnit);
  files.sort(byCodeUnit);
  const out: string[] = [];
  for (const d of dirs) out.push(...(await scan(root, rel ? `${rel}/${d}` : d)));
  for (const f of files) out.push(rel ? `${rel}/${f}` : f);
  return out;
}
