/** Most documents the "no longer exists" state lists. */
export const NEARBY_MAX = 5;

function folderOf(path: string): string {
  const i = path.lastIndexOf("/");
  return i === -1 ? "" : path.slice(0, i);
}

/**
 * The documents closest to a path that is gone: those in its folder, else in the nearest parent folder
 * that has any (the root included); none when the folder holds nothing else. `paths` is the tree order,
 * which the result keeps.
 */
export function nearbyDocs(gone: string, paths: string[]): string[] {
  const others = paths.filter((p) => p !== gone);
  let dir = folderOf(gone);
  for (;;) {
    const here = others.filter((p) => folderOf(p) === dir);
    if (here.length) return here.slice(0, NEARBY_MAX);
    if (dir === "") return [];
    dir = folderOf(dir);
  }
}
