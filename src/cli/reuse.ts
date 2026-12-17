import { type Lock, readLock } from "../server/session/lock.js";

export interface LiveServer {
  url: string;
  /** Pages connected to its event stream when asked. */
  clients: number;
}

const ASK_MS = 1000;

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(ASK_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/**
 * The server already running for this folder, or null. The lock is only a pointer: the server has to
 * answer for the same folder, or the lock is stale (crashed server, recycled port) and is ignored.
 */
export async function findLive(dir: string, hash: string): Promise<LiveServer | null> {
  const lock: Lock | null = readLock(dir, hash);
  if (!lock) return null;
  const base = `http://127.0.0.1:${lock.port}`;
  try {
    const body = (await getJson(`${base}/api/session`)) as { rootHash?: string; clients?: number };
    if (body.rootHash !== hash) return null;
    return { url: `${base}/`, clients: Number(body.clients ?? 0) };
  } catch {
    return null;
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
