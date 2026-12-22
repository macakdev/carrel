import { useEffect, useMemo, useState } from "preact/hooks";
import { apiUrl } from "./api.js";
import { changedPaths } from "./changed.js";
import { changedStore, type Meta } from "./changed-store.js";
import { Doc, type DocMeta } from "./Doc.js";
import { Folders } from "./Folders.js";
import { startCommand, useFolders } from "./folder-list.js";
import { displayName, useFolderNames } from "./folder-names.js";
import { onChange, useLiveStatus } from "./live.js";
import { NavResizer } from "./NavResizer.js";
import { Outline, type OutlineEntry } from "./Outline.js";
import {
  currentFolder,
  currentHash,
  currentPath,
  navigate,
  replace,
  replaceFolder,
  subscribe,
} from "./router.js";
import { openSearch, shortcutLabel } from "./search-state.js";
import { Tree } from "./Tree.js";
import { getTheme, onTheme, setTheme } from "./theme.js";

/** Below this width the tree and outline fold behind buttons (keep in step with shell.css). */
const NARROW = "(max-width: 799.98px)";

type Panel = "files" | "outline" | null;

interface TreeData {
  name: string;
  rootId?: string;
  paths: string[];
  mtimes?: number[];
}

export function Shell() {
  const [folder, setFolder] = useState(currentFolder);
  const [path, setPath] = useState(currentPath);
  const [hash, setHash] = useState(currentHash);
  const [resolved, setResolved] = useState("");
  const [outline, setOutline] = useState<OutlineEntry[]>([]);
  const [meta, setMeta] = useState<DocMeta | null>(null);
  const [tree, setTree] = useState<TreeData | null>(null);
  const [open, setOpen] = useState<Panel>(null);
  const [seen, setSeen] = useState<Map<string, Meta>>(new Map());
  const [theme, setThemeState] = useState(getTheme);
  useEffect(() => onTheme(setThemeState), []);

  useEffect(
    () =>
      subscribe(() => {
        setFolder(currentFolder());
        setPath(currentPath());
        setHash(currentHash());
      }),
    [],
  );
  const live = useLiveStatus();
  // The folder being read was removed (here, in another tab, or before a Back): show one still served.
  const folders = useFolders();
  const held = folders.find((f) => f.id === folder);
  useEffect(() => {
    if (folders[0] && !held) replaceFolder(folders[0].id);
  }, [folders, held]);
  useEffect(() => {
    const load = (keep: boolean) =>
      fetch(apiUrl("tree", folder))
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json() as Promise<TreeData>;
        })
        .then((t) =>
          // The same list of files keeps its array, so the tree is not rebuilt for a new time.
          setTree((old) =>
            old &&
            old.paths.length === t.paths.length &&
            old.paths.every((p, i) => p === t.paths[i])
              ? { ...t, paths: old.paths }
              : t,
          ),
        )
        .catch(() => {
          if (!keep) setTree({ name: "", paths: [] });
        });
    setTree(null);
    setOutline([]);
    setMeta(null);
    void load(false);
    // The set of files changed, a file was edited (its time moves the changed mark) or the page was
    // away: the tree follows without a reload.
    return onChange((c) => {
      if (
        (c.tree || c.all || c.paths.length > 0) &&
        (c.folder === undefined || c.folder === folder)
      )
        void load(true);
    });
  }, [folder]);

  // What this browser read in this folder; reloaded when a doc is opened (the mark clears).
  const rootId = tree?.rootId;
  useEffect(() => {
    if (!rootId) return;
    let alive = true;
    const load = () =>
      void changedStore()
        .seen(rootId)
        .then((m) => alive && setSeen(m));
    load();
    const off = changedStore().subscribe(load);
    return () => {
      alive = false;
      off();
    };
  }, [rootId]);
  const changed = useMemo(
    () => (tree ? changedPaths(tree.paths, tree.mtimes ?? [], seen) : new Set<string>()),
    [tree, seen],
  );

  // Widening the window returns the panels to their zones: no overlay survives.
  useEffect(() => {
    const mq = window.matchMedia(NARROW);
    const onChange = () => {
      if (!mq.matches) setOpen(null);
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Choosing another document or heading closes the overlay.
  useEffect(() => setOpen(null), [path, hash]);

  // Escape closes the open overlay and gives the focus back to its button.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setOpen(null);
      document.getElementById(`panel-button-${open}`)?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Opening an overlay moves the focus into it so the keys work at once.
  useEffect(() => {
    if (!open) return;
    const zone = document.querySelector<HTMLElement>(
      open === "files" ? ".shell > nav" : ".shell > aside",
    );
    zone?.querySelector<HTMLElement>('[tabindex="0"], a')?.focus();
  }, [open]);

  // The tab title: "<doc title> · <folder>", the folder alone with no document open.
  useFolderNames();
  // From the folder list first: it is there before the tree, so the dropdown stays open across a switch.
  const named = held ?? tree;
  const shown = named?.name ? displayName(named.rootId, named.name) : "";
  useEffect(() => {
    document.title = meta?.title
      ? shown
        ? `${meta.title} · ${shown}`
        : meta.title
      : shown || "carrel";
  }, [meta?.title, shown]);

  const current = path || resolved;
  const hasOutline = outline.length > 0;
  const toggle = (panel: Exclude<Panel, null>) => setOpen(open === panel ? null : panel);

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents lint/a11y/noStaticElementInteractions: the click only closes an overlay after a link inside it was chosen; the keyboard path closes on the route change
    <div
      class="shell"
      data-panel={open ?? ""}
      onClick={(e) => {
        if (open && (e.target as HTMLElement).closest("nav a, aside a")) setOpen(null);
      }}
    >
      <header>
        <button
          type="button"
          class="panel-button files-button"
          id="panel-button-files"
          aria-expanded={open === "files"}
          onClick={() => toggle("files")}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
          Files
        </button>
        <span class="brand">Carrel</span>
        {shown && (
          <Folders folders={folders} current={folder} name={shown} stopped={live === "stopped"} />
        )}
        <button
          type="button"
          class="search-field"
          data-testid="search-field"
          aria-label={`Search in ${shown || "folder"}/`}
          onClick={openSearch}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <span class="search-field-label">Search in {shown || "folder"}/</span>
          <kbd>{shortcutLabel()}</kbd>
        </button>
        <div class="header-end">
          {hasOutline && (
            <button
              type="button"
              class="panel-button outline-button"
              id="panel-button-outline"
              aria-expanded={open === "outline"}
              onClick={() => toggle("outline")}
            >
              On this page
            </button>
          )}
          <span class="live" data-state={live} data-testid="live">
            <span class="live-dot" aria-hidden="true" />
            {live === "down" ? "Offline" : live === "stopped" ? "Stopped" : "Live"}
          </span>
          <button
            type="button"
            class="theme-toggle"
            aria-label="Dark theme"
            aria-pressed={theme === "dark"}
            data-testid="theme-toggle"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              {theme === "dark" ? (
                <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4M12 8a4 4 0 100 8 4 4 0 000-8z" />
              ) : (
                <path d="M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z" />
              )}
            </svg>
          </button>
        </div>
      </header>
      {live === "down" && (
        <div class="banner" role="status" data-testid="disconnected">
          Disconnected from the Carrel server. Reconnecting…
        </div>
      )}
      {live === "stopped" && (
        <div class="banner" role="status" data-testid="stopped">
          Carrel was stopped. To start it again, run{" "}
          <code>{held ? startCommand(held.path) : "carrel"}</code> in a terminal.
        </div>
      )}
      {tree ? (
        <Tree
          name={tree.name}
          paths={tree.paths}
          changed={changed}
          current={current}
          onOpen={navigate}
        />
      ) : (
        <nav aria-label="Files" />
      )}
      <main>
        <Doc
          folder={folder}
          rootId={rootId}
          path={path}
          hash={hash}
          paths={tree?.paths}
          onOutline={setOutline}
          onMeta={setMeta}
          onResolved={(p) => {
            replace(p);
            setResolved(p);
          }}
        />
      </main>
      <NavResizer />
      <aside aria-label={hasOutline ? "On this page" : undefined}>
        <Outline entries={outline} path={current} counts={meta} />
      </aside>
      {open && <div class="scrim" aria-hidden="true" onClick={() => setOpen(null)} />}
    </div>
  );
}
