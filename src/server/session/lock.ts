import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export interface Lock {
  pid: number;
  port: number;
  rootHash: string;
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

/** The first 16 hex characters of the SHA-256 of the folder's real path. */
export function rootHash(realRoot: string): string {
  return createHash("sha256").update(realRoot).digest("hex").slice(0, 16);
}

const lockFile = (dir: string, hash: string): string => join(dir, `${hash}.json`);

/** The lock for a folder, or null when there is none or it is not a lock. */
export function readLock(dir: string, hash: string): Lock | null {
  try {
    const v = JSON.parse(readFileSync(lockFile(dir, hash), "utf8")) as Partial<Lock>;
    if (
      Number.isInteger(v.pid) &&
      Number.isInteger(v.port) &&
      v.rootHash === hash &&
      typeof v.port === "number" &&
      typeof v.pid === "number"
    )
      return { pid: v.pid, port: v.port, rootHash: hash };
  } catch {
    // missing or unreadable: no lock
  }
  return null;
}

export function writeLock(dir: string, lock: Lock): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(lockFile(dir, lock.rootHash), `${JSON.stringify(lock)}\n`);
}

/** Removes the lock only when it is this process's own. */
export function removeLock(dir: string, hash: string, pid: number = process.pid): void {
  if (readLock(dir, hash)?.pid === pid) rmSync(lockFile(dir, hash), { force: true });
}
