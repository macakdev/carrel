import { readLock } from "../server/session/lock.js";

export interface LiveServer {
  url: string;
  /** Pages connected to its event stream when asked. */
  clients: number;
  /** Real paths of the folders it holds. */
  folders: string[];
  /** Folder ids by real path. */
  ids: Map<string, string>;
}

const ASK_MS = 1000;

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(ASK_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** Asks `/api/session` of the server on `port`; null when nobody answers it as a carrel server. */
async function ask(port: number, pid?: number): Promise<LiveServer | null> {
  const base = `http://127.0.0.1:${port}`;
  try {
    const body = (await getJson(`${base}/api/session`)) as {
      pid?: number;
      clients?: number;
      folders?: Array<{ id: string; path: string }>;
    };
    if (pid !== undefined && body.pid !== pid) return null;
    if (!Array.isArray(body.folders)) return null;
    return {
      url: `${base}/`,
      clients: Number(body.clients ?? 0),
      folders: body.folders.map((f) => f.path),
      ids: new Map(body.folders.map((f) => [f.path, f.id])),
    };
  } catch {
    return null;
  }
}

/**
 * The server already running, or null. The lock is only a pointer: the server has to answer with the
 * same pid, or the lock is stale (crashed server, recycled port) and is ignored.
 */
export async function findLive(dir: string): Promise<LiveServer | null> {
  const lock = readLock(dir);
  return lock ? ask(lock.port, lock.pid) : null;
}

/** Polls the server until it holds every path (3 s by default); returns the fresh state or null on timeout. */
export async function waitForFolders(
  live: LiveServer,
  paths: string[],
  ms = 3000,
): Promise<LiveServer | null> {
  const port = Number(new URL(live.url).port);
  const until = Date.now() + ms;
  for (;;) {
    const now = await ask(port);
    if (now && paths.every((p) => now.folders.includes(p))) return now;
    if (Date.now() >= until) return null;
    await new Promise((r) => setTimeout(r, 50));
  }
}

/** Asks the live server to send its pages the `focus` event; returns how many it reached. */
export async function sendFocus(live: LiveServer): Promise<number> {
  try {
    const body = (await getJson(`${live.url}api/session/focus`)) as { clients?: number };
    return Number(body.clients ?? 0);
  } catch {
    return 0;
  }
}
