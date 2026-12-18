import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { ageLabel } from "./age.js";
import { apiUrl } from "./api.js";
import { type BlockDiff, blocksOf, countDiff, diffBlocks } from "./block-diff.js";
import { ChangedBar } from "./ChangedBar.js";
import { changedStore } from "./changed-store.js";
import { type Linked, LinkedFrom } from "./LinkedFrom.js";
import { onChange } from "./live.js";
import { NoteForAgent } from "./NoteForAgent.js";
import { nearbyDocs } from "./nearby.js";
import type { OutlineEntry } from "./Outline.js";
import { enhance } from "./rich.js";
import { navigate, toHref } from "./router.js";
import { applyTints, blockIndexes, changeTargets, clearTints } from "./tints.js";

/** What the document says about itself (`/api/doc`), shown above the title and counted in the outline. */
interface Meta {
  path: string;
  title: string;
  mtime: number;
  words: number;
  linksOut: number;
}

/** What `Doc` reports to the shell: the title for the tab and the link counts for the outline. */
export interface DocMeta {
  title: string;
  linksOut: number;
  /** Null until the link index has answered. */
  linkedFrom: number | null;
}

type State =
  | { kind: "loading" }
  | { kind: "empty" }
  | { kind: "missing"; path: string }
  | { kind: "gone"; path: string }
  | { kind: "doc"; html: string };

/** In-place navigation for links the server wrote (`/path#anchor`); modifier clicks and new-tab links keep the browser default. */
function onArticleClick(e: MouseEvent): void {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
    return;
  const a = (e.target as Element | null)?.closest?.("a");
  if (!a || a.hasAttribute("target")) return;
  const href = a.getAttribute("href");
  if (!href?.startsWith("/") || href.startsWith("//")) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin) return;
  e.preventDefault();
  let path = url.pathname.replace(/^\/+/, "");
  let hash = url.hash.replace(/^#/, "");
  try {
    path = decodeURIComponent(path);
    hash = decodeURIComponent(hash);
  } catch {
    // keep raw
  }
  const slash = path.indexOf("/");
  if (slash < 0) navigate("", hash, path);
  else navigate(path.slice(slash + 1), hash, path.slice(0, slash));
}

function onNearbyClick(e: MouseEvent, path: string): void {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
    return;
  e.preventDefault();
  navigate(path);
}

/** What is compared against: the version last read, kept in memory until "Mark as read". */
interface Baseline {
  rootId: string;
  path: string;
  blocks: string[];
  at: number;
}

export function Doc({
  folder,
  rootId,
  path,
  hash = "",
  paths = [],
  onResolved,
  onOutline,
  onMeta,
}: {
  /** The folder id the document belongs to; notes for the agent are kept per folder id. */
  folder: string;
  /** The folder's root id (`/api/<folder>/tree`); the reading history is kept under it. */
  rootId?: string;
  path: string;
  hash?: string;
  /** Tree order of the served folder; the deleted-document state lists the nearest of them. */
  paths?: string[];
  onResolved?: (path: string) => void;
  onOutline?: (outline: OutlineEntry[]) => void;
  onMeta?: (meta: DocMeta | null) => void;
}) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const latest = useRef(0);
  const linkedSeq = useRef(0);
  const resolved = useRef(onResolved);
  resolved.current = onResolved;
  const outline = useRef(onOutline);
  outline.current = onOutline;
  const onMetaRef = useRef(onMeta);
  onMetaRef.current = onMeta;
  const ref = useRef<HTMLElement>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [now, setNow] = useState(Date.now);
  const [linked, setLinked] = useState<Linked | null>(null);
  // The document on screen, for reloads: its path, its HTML and the scroll position to give back.
  const shown = useRef<{ path: string; html: string } | null>(null);
  const keepScroll = useRef<number | null>(null);
  const wanted = useRef(path);
  wanted.current = path;
  const folderRef = useRef(folder);
  folderRef.current = folder;

  // Changed since last read (AD-29, AD-35): the opened version, the baseline and the diff of the two.
  const [opened, setOpened] = useState<{ path: string; mtime: number; html: string } | null>(null);
  const [change, setChange] = useState<{ diff: BlockDiff; since: number } | null>(null);
  const baseline = useRef<Baseline | null>(null);
  const blockIdx = useRef<number[]>([]);
  const cursor = useRef(-1);

  function fetchLinked(docPath: string): void {
    const seq = ++linkedSeq.current;
    fetch(apiUrl(`doc?path=${encodeURIComponent(docPath)}&linked=only`, folderRef.current))
      .then((r) => (r.ok ? (r.json() as Promise<Linked>) : null))
      .then((data) => {
        if (data && seq === linkedSeq.current) setLinked(data);
      })
      .catch(() => {});
  }

  // `reload` is a refetch of what is on screen after a file change: no loading state, no flash,
  // the scroll position stays, and a failure to reach the server leaves the page as it is.
  function load(reload: boolean): void {
    const id = ++latest.current;
    const want = wanted.current;
    // AD-18: the document first (`linked=0`, no wait for the link index), the Linked-from list after.
    const route = want ? `doc?path=${encodeURIComponent(want)}&linked=0` : "doc?linked=0";
    const url = apiUrl(route, folderRef.current);
    fetch(url)
      .then(async (res) => {
        if (id !== latest.current) return;
        if (!res.ok) {
          if (reload && res.status !== 404) return;
          outline.current?.([]);
          setMeta(null);
          const was = shown.current?.path;
          shown.current = null;
          if (reload && was) return setState({ kind: "gone", path: was });
          return setState(want ? { kind: "missing", path: want } : { kind: "empty" });
        }
        const body = (await res.json()) as Meta & { html: string; outline?: OutlineEntry[] };
        if (id !== latest.current) return;
        const prev = shown.current;
        const same = reload && prev?.path === body.path;
        if (!same || prev?.html !== body.html) {
          keepScroll.current = same ? window.scrollY : null;
          shown.current = { path: body.path, html: body.html };
          setState({ kind: "doc", html: body.html });
        }
        outline.current?.(body.outline ?? []);
        setOpened({ path: body.path, mtime: body.mtime, html: body.html });
        setMeta({
          path: body.path,
          title: body.title,
          mtime: body.mtime,
          words: body.words,
          linksOut: body.linksOut,
        });
        setNow(Date.now());
        if (!want && !reload) resolved.current?.(body.path);
        fetchLinked(body.path);
      })
      .catch(() => {
        if (id !== latest.current || reload) return;
        outline.current?.([]);
        setMeta(null);
        setState(want ? { kind: "missing", path: want } : { kind: "empty" });
      });
  }

  // The age text is re-rendered each minute.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  const isDocNow = state.kind === "doc";
  useEffect(() => {
    onMetaRef.current?.(
      isDocNow && meta
        ? {
            title: meta.title,
            linksOut: meta.linksOut,
            linkedFrom: linked ? linked.linkedFromTotal : null,
          }
        : null,
    );
  }, [isDocNow, meta, linked]);

  useEffect(() => {
    setLinked(null);
    setMeta(null);
    shown.current = null;
    keepScroll.current = null;
    baseline.current = null;
    setOpened(null);
    setChange(null);
    load(false);
  }, [folder, path]);

  // The document is opened: compare it with the version this browser last read, then store it as read
  // (so the tree mark clears). A reload of the open doc is compared with the same baseline.
  useEffect(() => {
    if (!opened || !rootId) return;
    let alive = true;
    const blocks = blocksOf(opened.html);
    void (async () => {
      let base = baseline.current;
      if (!base || base.rootId !== rootId || base.path !== opened.path) {
        const rec = await changedStore().read(rootId, opened.path);
        if (!alive) return;
        base = rec ? { rootId, path: opened.path, blocks: rec.blocks, at: rec.at } : null;
      }
      const now = Date.now();
      if (!base) {
        baseline.current = { rootId, path: opened.path, blocks, at: now };
        setChange(null);
        await changedStore().write(rootId, opened.path, { mtime: opened.mtime, at: now, blocks });
        return;
      } else {
        baseline.current = base;
        const diff = diffBlocks(base.blocks, blocks);
        const c = countDiff(diff);
        setChange(c.added + c.changed + c.removed > 0 ? { diff, since: base.at } : null);
      }
      // The tree dot clears now; the text record stays until "Mark as read".
      await changedStore().opened(rootId, opened.path, opened.mtime);
    })();
    return () => {
      alive = false;
    };
  }, [opened, rootId]);

  function markRead(): void {
    const b = baseline.current;
    if (b && opened) {
      const blocks = blocksOf(opened.html);
      const at = Date.now();
      baseline.current = { ...b, blocks, at };
      void changedStore().write(b.rootId, opened.path, { mtime: opened.mtime, at, blocks });
    }
    setChange(null);
  }

  function nextChange(): void {
    const el = ref.current;
    if (!el) return;
    const targets = changeTargets(el);
    if (!targets.length) return;
    cursor.current = (cursor.current + 1) % targets.length;
    targets[cursor.current]?.scrollIntoView({ block: "center" });
  }

  // A change in the folder: reload the open document when it is named (or after a reconnect, or while
  // the document is gone or missing so a restored file returns), otherwise only refresh Linked from.
  useEffect(
    () =>
      onChange((c) => {
        if (c.folder !== undefined && c.folder !== folderRef.current) return;
        const open = shown.current?.path;
        const named = (p: string) => c.paths.includes(p);
        if (c.all || (open && named(open)) || (wanted.current && named(wanted.current))) {
          load(true);
        } else if (open) {
          fetchLinked(open);
        }
      }),
    [],
  );

  const isDoc = state.kind === "doc";
  useEffect(() => {
    const el = ref.current;
    el?.addEventListener("click", onArticleClick);
    return () => el?.removeEventListener("click", onArticleClick);
  }, [isDoc]);

  const html = state.kind === "doc" ? state.html : null;
  // Give the scroll position back before the browser paints, and again once code blocks and diagrams
  // have changed the heights.
  useLayoutEffect(() => {
    if (html !== null && keepScroll.current !== null) window.scrollTo(0, keepScroll.current);
  }, [html]);
  // The indexes of the blocks are read before `enhance` swaps elements.
  useLayoutEffect(() => {
    if (html !== null && ref.current) blockIdx.current = blockIndexes(ref.current);
  }, [html]);
  const diff = change?.diff ?? null;
  useEffect(() => {
    const el = ref.current;
    if (!el || html === null) return;
    cursor.current = -1;
    if (diff) applyTints(el, blockIdx.current, diff);
    else clearTints(el);
  }, [html, diff]);
  useEffect(() => {
    if (html === null || !ref.current) return;
    const y = keepScroll.current;
    void enhance(ref.current).then(() => {
      if (y !== null && keepScroll.current === y) {
        window.scrollTo(0, y);
        keepScroll.current = null;
      }
    });
  }, [html]);
  useEffect(() => {
    if (html === null || !hash || keepScroll.current !== null) return;
    document.getElementById(hash)?.scrollIntoView();
  }, [html, hash]);

  if (state.kind === "loading") return null;
  if (state.kind === "empty") return <p>No Markdown files found in this folder.</p>;
  if (state.kind === "missing")
    return (
      <p>
        <code>{state.path}</code> was not found in this folder. Choose a file from the tree.
      </p>
    );
  if (state.kind === "gone") {
    const near = nearbyDocs(state.path, paths);
    return (
      <div class="gone" data-testid="gone" role="status">
        <p>
          <code>{state.path}</code> no longer exists.
        </p>
        {near.length > 0 && (
          <>
            <p class="gone-label">Nearby documents</p>
            <ul>
              {near.map((p) => (
                <li key={p}>
                  <a href={toHref(p)} onClick={(e) => onNearbyClick(e, p)}>
                    {p}
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    );
  }
  // The server sanitizes the rendered HTML with sanitize-html (AD-03, AD-04), so the string is safe to insert.
  return (
    <>
      {meta && (
        <div class="doc-meta" data-testid="doc-meta">
          <span class="doc-meta-path">{meta.path.split("/").join(" / ")}</span>
          <span class="doc-meta-age">updated {ageLabel(meta.mtime, now)}</span>
          <span class="doc-meta-words">{meta.words.toLocaleString("en-US")} words</span>
        </div>
      )}
      {change && (
        <ChangedBar
          counts={countDiff(change.diff)}
          since={change.since}
          now={now}
          onNext={nextChange}
          onRead={markRead}
        />
      )}
      <article ref={ref} data-testid="doc" dangerouslySetInnerHTML={{ __html: state.html }} />
      {linked && <LinkedFrom data={linked} />}
      <NoteForAgent path={path} folder={folder} article={ref} />
    </>
  );
}
