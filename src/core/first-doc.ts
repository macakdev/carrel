/** README.md, then index.md at the root (case-insensitive), else the first in tree order. */
export function firstDoc(paths: string[]): string | undefined {
  for (const name of ["readme.md", "index.md"]) {
    const hit = paths.find((p) => !p.includes("/") && p.toLowerCase() === name);
    if (hit) return hit;
  }
  return paths[0];
}
