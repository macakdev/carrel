import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export interface Lock {
  pid: number;
  port: number;
}

type Env = Record<string, string | undefined>;

/** The OS state directory for Carrel (AD-05); `CARREL_STATE_DIR` overrides it (tests). */
export function stateDir(env: Env, platform: string = process.platform): string {
  if (env.CARREL_STATE_DIR) return env.CARREL_STATE_DIR;
  if (env.XDG_STATE_HOME) return join(env.XDG_STATE_HOME, "carrel");
  if (platform === "darwin") return join(homedir(), "Library", "Application Support", "carrel");
  if (platform === "win32")
    return join(env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"), "carrel");
  return join(homedir(), ".local", "state", "carrel");
}

const lockFile = (dir: string): string => join(dir, "server.json");

/** The server's lock (one per machine and state dir, not per folder), or null when there is none or it is not a lock. */
export function readLock(dir: string): Lock | null {
  try {
    const v = JSON.parse(readFileSync(lockFile(dir), "utf8")) as Partial<Lock>;
    if (
      typeof v.pid === "number" &&
      typeof v.port === "number" &&
      Number.isInteger(v.pid) &&
      Number.isInteger(v.port)
    )
      return { pid: v.pid, port: v.port };
  } catch {
    // missing or unreadable: no lock
  }
  return null;
}

export function writeLock(dir: string, lock: Lock): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(lockFile(dir), `${JSON.stringify(lock)}\n`);
}

/** Removes the lock only when it is this process's own. */
export function removeLock(dir: string, pid: number = process.pid): void {
  if (readLock(dir)?.pid === pid) rmSync(lockFile(dir), { force: true });
}
