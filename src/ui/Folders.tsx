import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import {
  type FolderInfo,
  initials,
  removeFolder,
  stopCarrel,
  useChangedCounts,
} from "./folder-list.js";
import { displayName, MAX_NAME, renameFolder, useFolderNames } from "./folder-names.js";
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

const PENCIL = (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M4 20l1-4L16.5 4.5a2 2 0 0 1 3 3L8 19z" />
  </svg>
);

const CROSS = (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    aria-hidden="true"
  >
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

interface RowProps {
  folder: FolderInfo;
  tile: string;
  current: boolean;
  active: boolean;
  changed: number;
  renaming: boolean;
  onActive: () => void;
  onChoose: () => void;
  onRename: (on: boolean) => void;
  /** Absent for the only folder: Carrel always serves one. */
  onRemove?: () => void;
}

function Row(p: RowProps) {
  const f = p.folder;
  const shown = displayName(f.rootId, f.name);
  const rename = useRef<HTMLButtonElement>(null);
  const tile = (
    <span class="folder-tile" aria-hidden="true" style={{ background: p.tile }}>
      {initials(shown)}
    </span>
  );
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: hovering only moves the highlight the arrow keys move
    <div
      class={`folder-option${p.active ? " active" : ""}${p.current ? " current" : ""}`}
      data-folder={f.id}
      onMouseEnter={p.onActive}
    >
      {p.renaming ? (
        <div key="field" class="folder-choose">
          {tile}
          <span class="folder-text">
            <NameField
              folder={f}
              value={shown}
              onDone={(refocus) => {
                p.onRename(false);
                if (refocus) rename.current?.focus();
              }}
            />
            <span class="folder-path">{f.path}</span>
          </span>
        </div>
      ) : (
        <button
          key="choose"
          type="button"
          class="folder-choose"
          aria-current={p.current ? "true" : undefined}
          onClick={p.onChoose}
        >
          {tile}
          <span class="folder-text">
            <span class="folder-title">{shown}</span>
            <span class="folder-path">{f.path}</span>
          </span>
          {p.changed > 0 && (
            <span
              class="folder-count"
              data-testid="folder-count"
              role="img"
              aria-label={`${p.changed} changed since you last read`}
            >
              {p.changed}
            </span>
          )}
          {p.current && (
            <span class="folder-tick" aria-hidden="true">
              ✓
            </span>
          )}
        </button>
      )}
      <button
        key="rename"
        type="button"
        class="folder-action"
        ref={rename}
        aria-label={`Rename ${shown}`}
        title="Rename"
        onClick={() => p.onRename(!p.renaming)}
      >
        {PENCIL}
      </button>
      {p.onRemove && (
        <button
          key="remove"
          type="button"
          class="folder-action"
          aria-label={`Remove ${shown} from Carrel`}
          title="Remove from Carrel (the files stay)"
          onClick={p.onRemove}
        >
          {CROSS}
        </button>
      )}
    </div>
  );
}

/** The name as a field: Enter or leaving it saves, Escape cancels, an empty name resets. */
function NameField(p: { folder: FolderInfo; value: string; onDone: (refocus: boolean) => void }) {
  const input = useRef<HTMLInputElement>(null);
  // Removing the field fires a blur of its own; only the first way out counts.
  const done = useRef(false);
  useEffect(() => input.current?.select(), []);
  const finish = (save: boolean, refocus: boolean) => {
    if (done.current) return;
    done.current = true;
    if (save) renameFolder(p.folder.rootId, p.folder.name, input.current?.value ?? "");
    p.onDone(refocus);
  };
  return (
    <input
      ref={input}
      class="folder-input"
      type="text"
      maxLength={MAX_NAME}
      defaultValue={p.value}
      placeholder={p.folder.name}
      aria-label={`New name for ${p.value}`}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== "Escape") return;
        if (e.isComposing) return;
        e.preventDefault();
        e.stopPropagation();
        finish(e.key === "Enter", true);
      }}
      onBlur={() => finish(true, false)}
    />
  );
}

/** Asks before a folder leaves Carrel. A native modal: Escape and a click beside it cancel. */
function ConfirmRemove(p: { name: string; path: string; onYes: () => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const yes = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    dialog.current?.showModal();
    yes.current?.focus();
  }, []);
  const close = () => dialog.current?.close();
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the click beside the dialog is an extra; Escape and Cancel are the keyboard ways out
    <dialog
      ref={dialog}
      class="folder-dialog"
      aria-labelledby="remove-title"
      aria-describedby="remove-text"
      onClose={p.onClose}
      onClick={(e) => e.target === dialog.current && close()}
      // Escape closes this dialog only, not the dropdown under it.
      onKeyDown={(e) => e.key === "Escape" && e.stopPropagation()}
    >
      <div class="folder-dialog-body">
        <h2 id="remove-title">Remove “{p.name}” from Carrel?</h2>
        <p id="remove-text">
          It closes in every tab. The files in <code>{p.path}</code> stay as they are.
        </p>
        <div class="folder-dialog-actions">
          <button type="button" onClick={close}>
            Cancel
          </button>
          <button
            type="button"
            class="danger"
            ref={yes}
            onClick={() => {
              close();
              p.onYes();
            }}
          >
            Remove
          </button>
        </div>
      </div>
    </dialog>
  );
}

/** "Stop Carrel" with one confirmation in place. */
function Stop({ onFail }: { onFail: () => void }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const ask = useRef<HTMLButtonElement>(null);
  const confirm = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (asking) confirm.current?.focus();
  }, [asking]);
  if (!asking)
    return (
      <button key="ask" type="button" class="folder-stop" ref={ask} onClick={() => setAsking(true)}>
        Stop Carrel
      </button>
    );
  return (
    <div key="confirm" class="folder-confirm">
      <span id="stop-question">Stop Carrel? Every folder closes, in all tabs.</span>
      <button type="button" onClick={() => setAsking(false)}>
        Cancel
      </button>
      <button
        type="button"
        class="danger"
        aria-describedby="stop-question"
        ref={confirm}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          if (await stopCarrel()) return;
          setBusy(false);
          setAsking(false);
          onFail();
        }}
      >
        Stop
      </button>
    </div>
  );
}

/**
 * The folder button of the header (Reader.Folders, AD-36) and its dropdown: a row per folder with
 * initials, name and path, a control that renames it in this browser (AD-39) and one that removes it
 * from the server; below them, Stop Carrel (AD-38). The arrow keys and Enter work on the button; Tab
 * moves into the rows. Folders are added from the terminal only.
 */
export function Folders({
  folders,
  current,
  name,
  stopped,
}: {
  folders: FolderInfo[];
  current: string;
  name: string;
  stopped: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [removing, setRemoving] = useState<FolderInfo | null>(null);
  useFolderNames();
  const root = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const counts = useChangedCounts(folders, folders.length > 1);

  const close = (refocus: boolean) => {
    setOpen(false);
    setRenaming(null);
    setRemoving(null);
    if (refocus) button.current?.focus();
  };
  const choose = (f: FolderInfo) => {
    close(true);
    if (f.id !== current) navigate("", "", f.id);
  };

  const remove = async (f: FolderInfo) => {
    // The row goes away with its button, so the focus moves to the header button first.
    button.current?.focus();
    setFailed(!(await removeFolder(f.id)));
  };
  useEffect(() => {
    if (stopped) close(false);
  }, [stopped]);
  useEffect(() => setActive((a) => Math.min(a, Math.max(0, folders.length - 1))), [folders.length]);

  // Before paint, so an Escape right after opening is not missed.
  useLayoutEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (root.current?.contains(e.target as Node)) return;
      // A name being typed is saved by its blur, which must come before the field is removed.
      const focused = document.activeElement;
      if (focused instanceof HTMLElement && root.current?.contains(focused)) focused.blur();
      close(false);
    };
    const el = root.current;
    const onEscape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      close(true);
    };
    const onLeave = (e: FocusEvent) => {
      if (e.relatedTarget && !el?.contains(e.relatedTarget as Node)) close(false);
    };
    document.addEventListener("mousedown", away);
    el?.addEventListener("keydown", onEscape);
    el?.addEventListener("focusout", onLeave);
    return () => {
      document.removeEventListener("mousedown", away);
      el?.removeEventListener("keydown", onEscape);
      el?.removeEventListener("focusout", onLeave);
    };
  }, [open]);

  const openMenu = () => {
    setActive(
      Math.max(
        0,
        folders.findIndex((f) => f.id === current),
      ),
    );
    setFailed(false);
    setOpen(true);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (folders.length === 0) return;
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openMenu();
      }
      return;
    }
    if (e.key === "ArrowDown") {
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
    }
  };

  return (
    <span class="folders" ref={root}>
      <button
        type="button"
        class="folder-button"
        ref={button}
        disabled={stopped}
        aria-label={`Folder: ${name}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="folder-menu"
        onKeyDown={onKeyDown}
        onClick={() => (open ? close(false) : openMenu())}
      >
        {ICON}
        <span class="folder-name">{name}</span>
        <span class="folder-caret" aria-hidden="true">
          ▾
        </span>
      </button>
      {open && (
        <div class="folder-menu" id="folder-menu" role="dialog" aria-label="Open folders">
          {folders.map((f, i) => (
            <Row
              key={f.id}
              folder={f}
              tile={TILES[i % TILES.length] as string}
              current={f.id === current}
              active={i === active}
              changed={counts.get(f.id) ?? 0}
              renaming={renaming === f.id}
              onActive={() => setActive(i)}
              onChoose={() => choose(f)}
              onRename={(on) => setRenaming(on ? f.id : null)}
              onRemove={folders.length > 1 ? () => setRemoving(f) : undefined}
            />
          ))}
          <div class="folder-rule" />
          <p class="folder-hint">
            Add a folder by running <code>carrel ~/path</code> in a terminal. It opens here, in the
            same tab.
          </p>
          <div class="folder-rule" />
          <Stop onFail={() => setFailed(true)} />
          {removing && (
            <ConfirmRemove
              name={displayName(removing.rootId, removing.name)}
              path={removing.path}
              onYes={() => void remove(removing)}
              onClose={() => setRemoving(null)}
            />
          )}
          {failed && (
            <p class="folder-hint" role="alert">
              Carrel did not do that. Reload the page and try again.
            </p>
          )}
        </div>
      )}
    </span>
  );
}
