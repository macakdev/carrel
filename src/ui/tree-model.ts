export interface TreeNode {
  name: string;
  path: string;
  kind: "dir" | "file";
  children: TreeNode[];
}

/** Nests a flat list that is already in tree order; insertion order is display order. */
export function buildTree(paths: string[]): TreeNode {
  const root: TreeNode = { name: "", path: "", kind: "dir", children: [] };
  const dirs = new Map<string, TreeNode>([["", root]]);
  for (const p of paths) {
    const parts = p.split("/");
    let parent = root;
    let acc = "";
    for (let i = 0; i < parts.length - 1; i++) {
      acc = acc ? `${acc}/${parts[i]}` : (parts[i] as string);
      let dir = dirs.get(acc);
      if (!dir) {
        dir = { name: parts[i] as string, path: acc, kind: "dir", children: [] };
        dirs.set(acc, dir);
        parent.children.push(dir);
      }
      parent = dir;
    }
    parent.children.push({
      name: parts[parts.length - 1] as string,
      path: p,
      kind: "file",
      children: [],
    });
  }
  return root;
}

/** Items in display order, descending only into expanded folders. */
export function visibleItems(root: TreeNode, expanded: Set<string>): TreeNode[] {
  const out: TreeNode[] = [];
  const walk = (n: TreeNode) => {
    for (const c of n.children) {
      out.push(c);
      if (c.kind === "dir" && expanded.has(c.path)) walk(c);
    }
  };
  walk(root);
  return out;
}

/** True when a document anywhere under the folder `dir` is in `changed` (a collapsed folder shows the hint). */
export function hasChangedInside(dir: TreeNode, changed: Set<string> | undefined): boolean {
  if (!changed || changed.size === 0) return false;
  return dir.children.some((c) =>
    c.kind === "dir" ? hasChangedInside(c, changed) : changed.has(c.path),
  );
}

/** Folder paths that contain `path`, outermost first. */
export function ancestors(path: string): string[] {
  const parts = path.split("/");
  const out: string[] = [];
  for (let i = 1; i < parts.length; i++) out.push(parts.slice(0, i).join("/"));
  return out;
}
