import { readFile, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { Hono } from "hono";
import { judgeAction } from "./actions.js";
import { createRoots, type Roots } from "./roots.js";
import { createRoutes } from "./routes/index.js";
import type { Session } from "./session/session.js";
import type { Watcher } from "./watch/watcher.js";

export interface AppOptions {
  /** The served folder (read-only); the one-folder form of `roots`. */
  root?: string;
  /** The folders to serve; wins over `root`. */
  roots?: Roots;
  /** The built UI folder. */
  uiDir: string;
  /** File watcher; without one the server has no `/api/events` and the index expires after five seconds. */
  watcher?: Watcher;
  /** The connected pages; enables `/api/session` (tab reuse). */
  session?: Session;
  /** Ends the server; enables `POST /api/session/stop`. */
  stop?: () => void;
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
    if (c.req.method !== "GET") {
      const verdict = judgeAction(c);
      if (verdict === "refuse") return c.text("Method Not Allowed", 405, { allow: "GET" });
      if (verdict === "forbid") return c.text("Forbidden", 403);
    }
    await next();
  });

  let roots = opts.roots;
  if (!roots) {
    if (opts.root === undefined) throw new Error("createApp needs root or roots");
    const own = createRoots();
    if (opts.watcher) {
      const root = own.attach(opts.root, opts.watcher);
      // A watcher was handed in: its batches reach the pages without waiting for a first request.
      void own.open(root.id);
    } else own.add(opts.root);
    roots = own;
  }
  const held = roots;
  app.route("/api", createRoutes({ roots: held, session: opts.session, stop: opts.stop }));

  app.get("*", async (c) => {
    let path: string;
    try {
      path = decodeURIComponent(new URL(c.req.url).pathname);
    } catch {
      return c.text("Bad Request", 400);
    }
    const first = path.split("/")[1] ?? "";
    const file = resolve(uiDir, `.${path}`);
    if (file !== uiDir && !file.startsWith(uiDir + sep)) return c.text("Forbidden", 403);
    const known = held.get(first) !== undefined;
    const isUiFile = await stat(file).then(
      (st) => st.isFile(),
      () => false,
    );
    if (!isUiFile && !known) {
      const firstRoot = held.list()[0];
      if (firstRoot && !path.startsWith("/api/")) {
        const search = new URL(c.req.url).search;
        const rest = path === "/" ? "/" : path;
        return c.redirect(`/${encodeURIComponent(firstRoot.id)}${rest}${search}`, 302);
      }
    }
    for (const candidate of isUiFile ? [file] : [resolve(uiDir, "index.html")]) {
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
