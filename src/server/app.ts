import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { Hono } from "hono";
import { createRoutes } from "./routes/index.js";
import type { Session } from "./session/session.js";
import type { Watcher } from "./watch/watcher.js";

export interface AppOptions {
  /** The served folder (read-only). */
  root: string;
  /** The built UI folder. */
  uiDir: string;
  /** File watcher; without one the server has no `/api/events` and the index expires after five seconds. */
  watcher?: Watcher;
  /** The connected pages; enables `/api/session` (tab reuse). */
  session?: Session;
}

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
};

const LOOPBACK = new Set(["127.0.0.1", "localhost", "[::1]"]);

function hostName(host: string | undefined): string {
  if (!host) return "";
  if (host.startsWith("[")) return host.slice(0, host.indexOf("]") + 1);
  return host.split(":")[0] ?? "";
}

export function createApp(opts: AppOptions): Hono {
  const app = new Hono();
  const uiDir = resolve(opts.uiDir);

  app.use("*", async (c, next) => {
    if (!LOOPBACK.has(hostName(c.req.header("host")))) return c.text("Forbidden", 403);
    await next();
  });

  app.use("*", async (c, next) => {
    if (c.req.method !== "GET") return c.text("Method Not Allowed", 405, { allow: "GET" });
    await next();
  });

  app.route(
    "/api",
    createRoutes({ root: opts.root, watcher: opts.watcher, session: opts.session }),
  );

  app.get("*", async (c) => {
    let path: string;
    try {
      path = decodeURIComponent(new URL(c.req.url).pathname);
    } catch {
      return c.text("Bad Request", 400);
    }
    const file = resolve(uiDir, `.${path}`);
    if (file !== uiDir && !file.startsWith(uiDir + sep)) return c.text("Forbidden", 403);
    for (const candidate of [file, resolve(uiDir, "index.html")]) {
      try {
        const body = await readFile(candidate);
        const type = TYPES[extname(candidate)] ?? "application/octet-stream";
        return c.body(new Uint8Array(body), 200, { "content-type": type });
      } catch {
        // try the next candidate (index.html fallback)
      }
    }
    return c.text("Not found", 404);
  });

  return app;
}
