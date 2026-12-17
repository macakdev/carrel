/** Heading id of a text: lowercase letters and digits joined by hyphens. */
export function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}

/** Returns a function that gives the id of each heading in document order (`-N` suffix for repeats). */
export function makeSlugger(): (text: string) => string {
  const seen = new Map<string, number>();
  return (text) => {
    const base = slug(text) || "section";
    const n = seen.get(base);
    seen.set(base, (n ?? 0) + 1);
    return n === undefined ? base : `${base}-${n}`;
  };
}

/** Frontmatter block (between two `---` lines at the very start) and the rest. */
export function splitFrontmatter(src: string): { front: string | null; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(src);
  if (!m) return { front: null, body: src };
  return { front: m[1] as string, body: src.slice(m[0].length) };
}
