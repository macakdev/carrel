import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/server/app.js";
import { createRoots } from "../src/server/roots.js";

/** A temp folder with the given files. `name` becomes the folder's own name (so its id). */
export function makeFolder(name: string, files: Record<string, string>): string {
  const parent = mkdtempSync(join(tmpdir(), "carrel-two-"));
  const root = join(parent, name);
  mkdirSync(root);
  for (const [f, body] of Object.entries(files)) {
    const p = join(root, f);
    mkdirSync(join(p, ".."), { recursive: true });
    writeFileSync(p, body);
  }
  return root;
}

export const HOST = { host: "127.0.0.1" };

/** An app over the given folders; returns it with the registry. */
export function appOver(...folders: string[]) {
  const roots = createRoots();
  for (const f of folders) roots.add(f);
  const app = createApp({ roots, uiDir: mkdtempSync(join(tmpdir(), "carrel-two-ui-")) });
  const get = (path: string, init: RequestInit = {}) =>
    app.request(path, { ...init, headers: HOST, redirect: "manual" } as RequestInit);
  return { app, roots, get };
}
