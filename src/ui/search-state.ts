import { useEffect, useState } from "preact/hooks";

type Listener = (open: boolean) => void;

const listeners = new Set<Listener>();
let isOpen = false;
let returnTo: HTMLElement | null = null;

function set(open: boolean): void {
  if (open === isOpen) return;
  isOpen = open;
  for (const l of listeners) l(open);
}

/** Opens the palette and remembers where focus was. */
export function openSearch(): void {
  if (isOpen) return;
  returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  set(true);
}

/** Closes the palette and puts focus back where it was. */
export function closeSearch(): void {
  if (!isOpen) return;
  set(false);
  const back = returnTo;
  returnTo = null;
  if (back?.isConnected) back.focus();
}

export function useSearchOpen(): boolean {
  const [open, setOpen] = useState(isOpen);
  useEffect(() => {
    listeners.add(setOpen);
    setOpen(isOpen);
    return () => {
      listeners.delete(setOpen);
    };
  }, []);
  return open;
}

/** `⌘K` on Apple platforms, `Ctrl K` elsewhere. */
export function shortcutLabel(): string {
  return /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K";
}
