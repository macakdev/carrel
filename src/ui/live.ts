import { useEffect, useState } from "preact/hooks";

/** One burst of file changes. `all` is set after a reconnect: anything may have changed while the page was away. */
export interface Change {
  paths: string[];
  tree: boolean;
  all?: boolean;
  /** The folder id the batch belongs to; absent after a reconnect (any folder may have changed). */
  folder?: string;
}

/** `stopped`: Carrel was stopped on purpose, from a page; the page still reconnects if it is started again. */
export type Status = "connecting" | "live" | "down" | "stopped";

const handlers = new Set<(c: Change) => void>();
const folderHandlers = new Set<() => void>();
const watchers = new Set<(s: Status) => void>();
let source: EventSource | null = null;
let status: Status = "connecting";
let wasDown = false;
let retry: ReturnType<typeof setTimeout> | null = null;

function setStatus(next: Status): void {
  if (next === status) return;
  status = next;
  for (const w of watchers) w(next);
}

const FLASH = "● ";
const FLASH_MS = 4000;

/** A repeat `carrel` run asks this page to show itself: flash the title; focus is best effort (AD-08). */
function flashTitle(): void {
  if (!document.title.startsWith(FLASH)) document.title = FLASH + document.title;
  setTimeout(() => {
    if (document.title.startsWith(FLASH)) document.title = document.title.slice(FLASH.length);
  }, FLASH_MS);
  try {
    window.focus();
  } catch {
    // nothing may depend on this
  }
}

function connect(): void {
  if (source || typeof EventSource === "undefined") return;
  const es = new EventSource("/api/events");
  source = es;
  es.addEventListener("open", () => {
    setStatus("live");
    if (wasDown) {
      wasDown = false;
      for (const h of handlers) h({ paths: [], tree: true, all: true });
      for (const h of folderHandlers) h();
    }
  });
  es.addEventListener("change", (e) => {
    try {
      const body = JSON.parse((e as MessageEvent<string>).data) as Change;
      for (const h of handlers)
        h({ paths: body.paths ?? [], tree: body.tree === true, folder: body.folder });
    } catch {
      // a malformed event is ignored
    }
  });
  es.addEventListener("focus", flashTitle);
  es.addEventListener("folders", () => {
    for (const h of folderHandlers) h();
  });
  es.addEventListener("stopped", () => setStatus("stopped"));
  es.addEventListener("error", () => {
    wasDown = true;
    if (status !== "stopped") setStatus("down");
    // The browser retries by itself while the state is CONNECTING; a closed source needs a new one.
    if (es.readyState === EventSource.CLOSED) {
      es.close();
      source = null;
      if (retry === null)
        retry = setTimeout(() => {
          retry = null;
          if (handlers.size || watchers.size) connect();
        }, 1000);
    }
  });
}

/** Calls `fn` for every change batch and after every reconnect. Returns the unsubscribe. */
export function onChange(fn: (c: Change) => void): () => void {
  handlers.add(fn);
  connect();
  return () => void handlers.delete(fn);
}

/** Calls `fn` when a folder was added to the server or removed (and after a reconnect). Returns the unsubscribe. */
export function onFolders(fn: () => void): () => void {
  folderHandlers.add(fn);
  connect();
  return () => void folderHandlers.delete(fn);
}

/** The connection state of the change stream, for the Live indicator and the banner. */
export function useLiveStatus(): Status {
  const [s, setS] = useState<Status>(status);
  useEffect(() => {
    watchers.add(setS);
    connect();
    setS(status);
    return () => void watchers.delete(setS);
  }, []);
  return s;
}
