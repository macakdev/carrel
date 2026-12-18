import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { watch } from "chokidar";

const requestsDir = (dir: string): string => join(dir, "requests");

/**
 * A repeat run hands its folder to the running server by writing a request file into the state dir (AD-37).
 * Written under a temp name and renamed, so the watcher never reads half a file. Directory 0700, file 0600.
 */
export function writeRequest(dir: string, folder: string): void {
  const reqs = requestsDir(dir);
  mkdirSync(reqs, { recursive: true, mode: 0o700 });
  const name = randomBytes(8).toString("hex");
  const tmp = join(reqs, `${name}.tmp`);
  writeFileSync(tmp, `${JSON.stringify({ path: folder })}\n`, { mode: 0o600 });
  renameSync(tmp, join(reqs, `${name}.json`));
}

/** The folder a request names, or null when the file is malformed, relative, or not a readable directory. */
function readRequest(file: string): string | null {
  try {
    const v = JSON.parse(readFileSync(file, "utf8")) as { path?: unknown };
    if (typeof v.path !== "string" || !isAbsolute(v.path)) return null;
    return statSync(v.path).isDirectory() ? v.path : null;
  } catch {
    return null;
  }
}

/**
 * Watches `<dir>/requests/`; each new `*.json` is read, deleted and, when valid, handed to `onFolder`.
 * Requests already waiting are handled too. Returns the function that stops watching.
 */
export function watchRequests(dir: string, onFolder: (path: string) => void): () => Promise<void> {
  const reqs = requestsDir(dir);
  mkdirSync(reqs, { recursive: true, mode: 0o700 });
  const watcher = watch(reqs, { depth: 0, ignoreInitial: false });
  const take = (file: string): void => {
    if (!file.endsWith(".json")) return;
    const folder = readRequest(file);
    rmSync(file, { force: true });
    if (folder) onFolder(folder);
  };
  watcher.on("add", take);
  return () => watcher.close();
}
