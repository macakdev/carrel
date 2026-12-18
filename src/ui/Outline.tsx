import { useEffect, useMemo, useState } from "preact/hooks";
import { navigate, toHref } from "./router.js";

export interface OutlineEntry {
  level: number;
  text: string;
  id: string;
}

interface Node {
  entry: OutlineEntry;
  children: Node[];
}

/** Distance from the top of the viewport at which a heading counts as reached. */
const READING_LINE = 96;

/** Nest the flat list: an entry goes under the nearest earlier entry with a smaller level. */
export function nest(entries: OutlineEntry[]): Node[] {
  const roots: Node[] = [];
  const stack: Node[] = [];
  for (const entry of entries) {
    const node: Node = { entry, children: [] };
    while (stack.length && (stack[stack.length - 1] as Node).entry.level >= entry.level)
      stack.pop();
    const parent = stack[stack.length - 1];
    (parent ? parent.children : roots).push(node);
    stack.push(node);
  }
  return roots;
}

/** The id of the last heading at or above the reading line; the first one before any is reached. */
function activeId(entries: OutlineEntry[]): string {
  let current = entries[0]?.id ?? "";
  for (const e of entries) {
    const el = document.getElementById(e.id);
    if (el && el.getBoundingClientRect().top <= READING_LINE) current = e.id;
  }
  return current;
}

function onLinkClick(e: MouseEvent, path: string, id: string, setActive: (id: string) => void) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
    return;
  e.preventDefault();
  navigate(path, id);
  document.getElementById(id)?.scrollIntoView();
  setActive(id);
}

function List({
  nodes,
  path,
  active,
  setActive,
}: {
  nodes: Node[];
  path: string;
  active: string;
  setActive: (id: string) => void;
}) {
  return (
    <ul>
      {nodes.map(({ entry, children }, i) => (
        // Ids repeat only if a document is malformed; the index keeps keys unique.
        <li key={`${entry.id}:${i}`}>
          <a
            href={`${toHref(path)}#${encodeURIComponent(entry.id)}`}
            aria-current={entry.id === active ? "location" : undefined}
            onClick={(e) => onLinkClick(e, path, entry.id, setActive)}
          >
            {entry.text}
          </a>
          {children.length > 0 && (
            <List nodes={children} path={path} active={active} setActive={setActive} />
          )}
        </li>
      ))}
    </ul>
  );
}

/** "On this page": the outline of the open document; nothing when it has no headings. */
export function Outline({
  entries,
  path,
  counts,
}: {
  entries: OutlineEntry[];
  path: string;
  /** Link counts of the open document; `linkedFrom` is null until the link index has answered. */
  counts?: { linkedFrom: number | null; linksOut: number } | null;
}) {
  const tree = useMemo(() => nest(entries), [entries]);
  const [active, setActive] = useState("");

  useEffect(() => {
    if (entries.length === 0) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      setActive(activeId(entries));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [entries]);

  if (entries.length === 0) return null;
  return (
    <div class="outline">
      <span class="outline-label" aria-hidden="true">
        On this page
      </span>
      <List nodes={tree} path={path} active={active} setActive={setActive} />
      {counts && (
        <div class="outline-counts" data-testid="outline-counts">
          {counts.linkedFrom !== null && (
            <button
              type="button"
              onClick={() => {
                const section = document.getElementById("linked-from");
                const details = section?.querySelector("details");
                if (details) details.open = true;
                section?.scrollIntoView();
              }}
            >
              Linked from <b>{counts.linkedFrom}</b>
            </button>
          )}
          <span>
            Links out <b>{counts.linksOut}</b>
          </span>
        </div>
      )}
    </div>
  );
}
