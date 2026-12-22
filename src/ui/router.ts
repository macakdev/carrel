type Listener = () => void;
const listeners = new Set<Listener>();

function segments(): string[] {
  const parts = location.pathname.replace(/^\/+/, "").split("/");
  return parts.map((p) => {
    try {
      return decodeURIComponent(p);
    } catch {
      return p;
    }
  });
}

/** The folder id: the first segment of the URL ("" before the server redirects `/`). */
export function currentFolder(): string {
  return segments()[0] ?? "";
}

/** Folder-relative document path from the URL; "" for the folder's own URL. */
export function currentPath(): string {
  return segments().slice(1).join("/");
}

/** Decoded fragment of the URL without the `#`. */
export function currentHash(): string {
  const h = location.hash.replace(/^#/, "");
  try {
    return decodeURIComponent(h);
  } catch {
    return h;
  }
}

export function toHref(path: string, folder: string = currentFolder()): string {
  return `/${[folder, ...path.split("/")].map(encodeURIComponent).join("/")}`;
}

function notify(): void {
  for (const l of listeners) l();
}

export function navigate(path: string, hash = "", folder: string = currentFolder()): void {
  history.pushState(null, "", toHref(path, folder) + (hash ? `#${encodeURIComponent(hash)}` : ""));
  notify();
}

/** Changes the URL without a history entry and without notifying. */
export function replace(path: string, folder: string = currentFolder()): void {
  history.replaceState(null, "", toHref(path, folder));
}

/** Opens a folder in place of the current history entry, which points to a folder no longer served. */
export function replaceFolder(folder: string): void {
  history.replaceState(null, "", toHref("", folder));
  notify();
}

export function subscribe(l: Listener): () => void {
  listeners.add(l);
  window.addEventListener("popstate", l);
  return () => {
    listeners.delete(l);
    window.removeEventListener("popstate", l);
  };
}
