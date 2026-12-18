import { useEffect, useRef, useState } from "preact/hooks";
import { type FolderInfo, initials, useChangedCounts, useFolders } from "./folder-list.js";
import { navigate } from "./router.js";

const TILES = ["#2457d6", "#1e6b3e", "#6b4fd8", "#b45309", "#0e7490", "#be185d"];

const ICON = (
  <svg
    width="15"
    height="15"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    aria-hidden="true"
  >
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
  </svg>
);

/**
 * The folder button of the header (Reader.Folders, AD-36). With one folder it is inert as in Reader.Main;
 * with several it opens a listbox of initials, name and path. Folders are added from the terminal only.
 */
export function Folders({ current, name }: { current: string; name: string }) {
  const folders = useFolders();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const many = folders.length > 1;
  const counts = useChangedCounts(folders, many);

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };
  const choose = (f: FolderInfo) => {
    close(true);
    if (f.id !== current) navigate("", "", f.id);
  };

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);

  const openMenu = () => {
    setActive(
      Math.max(
        0,
        folders.findIndex((f) => f.id === current),
      ),
    );
    setOpen(true);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!many) return;
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openMenu();
      }
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((active + 1) % folders.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((active - 1 + folders.length) % folders.length);
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      setActive(e.key === "Home" ? 0 : folders.length - 1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const f = folders[active];
      if (f) choose(f);
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <span class="folders" ref={root}>
      <button
        type="button"
        class="folder-button"
        ref={button}
        disabled={!many}
        aria-label={`Folder: ${name}`}
        aria-haspopup={many ? "listbox" : undefined}
        aria-expanded={many ? open : undefined}
        aria-controls={many ? "folder-menu" : undefined}
        onKeyDown={onKeyDown}
        onClick={() => (open ? close(false) : openMenu())}
      >
        {ICON}
        <span class="folder-name">{name}</span>
        {many && (
          <span class="folder-caret" aria-hidden="true">
            ▾
          </span>
        )}
      </button>
      {many && open && (
        <div class="folder-menu" id="folder-menu" role="listbox" aria-label="Open folders">
          {folders.map((f, i) => (
            // biome-ignore lint/a11y/useKeyWithClickEvents: the keys are handled on the button that owns the listbox (aria-activedescendant)
            <div
              key={f.id}
              id={`folder-opt-${i}`}
              role="option"
              tabIndex={-1}
              aria-selected={f.id === current}
              class={`folder-option${i === active ? " active" : ""}`}
              data-folder={f.id}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(f)}
            >
              <span
                class="folder-tile"
                aria-hidden="true"
                style={{ background: TILES[i % TILES.length] }}
              >
                {initials(f.name)}
              </span>
              <span class="folder-text">
                <span class="folder-title">{f.name}</span>
                <span class="folder-path">{f.path}</span>
              </span>
              {(counts.get(f.id) ?? 0) > 0 && (
                <span
                  class="folder-count"
                  data-testid="folder-count"
                  role="img"
                  aria-label={`${counts.get(f.id)} changed since you last read`}
                >
                  {counts.get(f.id)}
                </span>
              )}
              {f.id === current && (
                <span class="folder-tick" aria-hidden="true">
                  ✓
                </span>
              )}
            </div>
          ))}
          <div class="folder-rule" />
          <p class="folder-hint">
            Add a folder by running <code>carrel ~/path</code> in a terminal. It opens here, in the
            same tab.
          </p>
        </div>
      )}
    </span>
  );
}
