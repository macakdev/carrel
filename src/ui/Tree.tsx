import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { toHref } from "./router.js";
import { ancestors, buildTree, type TreeNode, visibleItems } from "./tree-model.js";

interface Props {
  name: string;
  paths: string[];
  current: string;
  onOpen: (path: string) => void;
}

export function Tree({ name, paths, current, onOpen }: Props) {
  const root = useMemo(() => buildTree(paths), [paths]);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(ancestors(current)));
  const [focus, setFocus] = useState("");
  const nav = useRef<HTMLElement>(null);

  // Folders on the path of the open document are expanded.
  useEffect(() => {
    const need = ancestors(current).filter((a) => !expanded.has(a));
    if (need.length) setExpanded(new Set([...expanded, ...need]));
  }, [current]);

  const items = visibleItems(root, expanded);
  const byPath = new Map(items.map((n) => [n.path, n]));
  const tabPath = byPath.has(focus)
    ? focus
    : byPath.has(current)
      ? current
      : (items[0]?.path ?? "");

  function toggle(path: string, open: boolean) {
    const next = new Set(expanded);
    if (open) next.add(path);
    else next.delete(path);
    setExpanded(next);
  }

  function moveTo(path: string) {
    setFocus(path);
    const el = nav.current?.querySelector<HTMLElement>(`[data-path="${CSS.escape(path)}"]`);
    el?.focus();
  }

  function onKeyDown(e: KeyboardEvent) {
    const target = e.target as HTMLElement;
    const path = target.getAttribute("data-path");
    if (path === null || target.getAttribute("role") !== "treeitem") return;
    const i = items.findIndex((n) => n.path === path);
    const node = items[i];
    if (!node) return;
    let handled = true;
    switch (e.key) {
      case "ArrowDown":
        if (items[i + 1]) moveTo((items[i + 1] as TreeNode).path);
        break;
      case "ArrowUp":
        if (i > 0) moveTo((items[i - 1] as TreeNode).path);
        break;
      case "Home":
        moveTo((items[0] as TreeNode).path);
        break;
      case "End":
        moveTo((items[items.length - 1] as TreeNode).path);
        break;
      case "ArrowRight":
        if (node.kind === "dir") {
          if (!expanded.has(node.path)) toggle(node.path, true);
          else if (node.children[0]) moveTo(node.children[0].path);
        }
        break;
      case "ArrowLeft":
        if (node.kind === "dir" && expanded.has(node.path)) toggle(node.path, false);
        else {
          const parent = ancestors(node.path).pop();
          if (parent !== undefined) moveTo(parent);
        }
        break;
      case "Enter":
      case " ":
        if (node.kind === "dir") toggle(node.path, !expanded.has(node.path));
        else onOpen(node.path);
        break;
      default:
        handled = false;
    }
    if (handled) e.preventDefault();
  }

  function renderNode(n: TreeNode) {
    const tab = n.path === tabPath ? 0 : -1;
    if (n.kind === "dir") {
      const open = expanded.has(n.path);
      return (
        <li
          key={n.path}
          role="treeitem"
          aria-expanded={open}
          data-path={n.path}
          tabIndex={tab}
          onFocus={(e) => e.target === e.currentTarget && setFocus(n.path)}
        >
          {/* biome-ignore lint/a11y/noStaticElementInteractions: the treeitem li owns the role and keyboard; this row is its mouse target (ARIA tree pattern) */}
          <span
            role="presentation"
            class="row dir"
            onClick={() => {
              toggle(n.path, !open);
              setFocus(n.path);
            }}
          >
            <span class="twisty" aria-hidden="true">
              {open ? "\u25BE" : "\u25B8"}
            </span>
            {n.name}
          </span>
          {/* biome-ignore lint/a11y/useSemanticElements: role=group inside a treeitem is the ARIA tree pattern */}
          {open && <ul role="group">{n.children.map((c) => renderNode(c))}</ul>}
        </li>
      );
    }
    const isCurrent = n.path === current;
    return (
      <li
        key={n.path}
        role="treeitem"
        aria-selected={isCurrent}
        data-path={n.path}
        tabIndex={tab}
        onFocus={(e) => e.target === e.currentTarget && setFocus(n.path)}
      >
        <a
          class="row file"
          href={toHref(n.path)}
          tabIndex={-1}
          aria-current={isCurrent ? "page" : undefined}
          onClick={(e) => {
            if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            onOpen(n.path);
          }}
        >
          {n.name}
        </a>
      </li>
    );
  }

  return (
    <nav aria-label={`Files in ${name}`} ref={nav} onKeyDown={onKeyDown}>
      {/* biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: role=tree on a list is the ARIA tree pattern */}
      <ul role="tree" aria-label={name}>
        {root.children.map((c) => renderNode(c))}
      </ul>
    </nav>
  );
}
