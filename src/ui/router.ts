type Listener = () => void;
const listeners = new Set<Listener>();

/** Root-relative document path from the URL; "" for the root URL. */
export function currentPath(): string {
  try {
    return decodeURIComponent(location.pathname).replace(/^\/+/, "");
  } catch {
    return location.pathname.replace(/^\/+/, "");
  }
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

export function toHref(path: string): string {
  return `/${path.split("/").map(encodeURIComponent).join("/")}`;
}

function notify(): void {
  for (const l of listeners) l();
}

export function navigate(path: string, hash = ""): void {
  history.pushState(null, "", toHref(path) + (hash ? `#${encodeURIComponent(hash)}` : ""));
  notify();
}

/** Changes the URL without a history entry and without notifying. */
export function replace(path: string): void {
  history.replaceState(null, "", toHref(path));
}

export function subscribe(l: Listener): () => void {
  listeners.add(l);
  window.addEventListener("popstate", l);
  return () => {
    listeners.delete(l);
    window.removeEventListener("popstate", l);
  };
}
