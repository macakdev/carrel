import { Hono } from "hono";
import type { OpenRoot, Roots } from "../roots.js";
import type { Session } from "../session/session.js";
import { assetRoute } from "./asset.js";
import { docRoute } from "./doc.js";
import { eventsRoute } from "./events.js";
import { foldersRoute } from "./folders.js";
import { searchRoute } from "./search.js";
import { sessionRoute } from "./session.js";
import { treeRoute } from "./tree.js";

const WARM_DELAY_MS = 2500;

/** The routes of one opened root, mounted as `/doc`, `/asset`, `/tree` and `/search`. */
function rootRoutes(id: string, open: OpenRoot, held: () => boolean): Hono {
  const routes = new Hono();
  routes.route("/doc", docRoute(open.base, open.ids, id));
  routes.route("/asset", assetRoute(open.base));
  routes.route("/tree", treeRoute(open.base));
  routes.route("/search", searchRoute(open.search));
  // Build the search index once the first document has long been shown (AD-17, 2 s start target); a query asks for it earlier; unref'd so it never keeps a process alive.
  setTimeout(() => held() && open.search.warm(), WARM_DELAY_MS).unref();
  return routes;
}

export function createRoutes(opts: { roots: Roots; session?: Session; stop?: () => void }): Hono {
  const routes = new Hono();
  // Keyed by the opened root, not its id: a folder removed and added again gets fresh routes.
  const built = new WeakMap<OpenRoot, Hono>();
  routes.route("/folders", foldersRoute(opts.roots));
  routes.route("/events", eventsRoute(opts.roots, opts.session));
  if (opts.session) routes.route("/session", sessionRoute(opts.session, opts.roots, opts.stop));
  // `/api/<folder>/doc|asset|tree|search`: the folder is resolved, opened (lazily) and handed the route as before (R-021).
  routes.all("/:folder/*", async (c) => {
    const id = c.req.param("folder");
    const open = await opts.roots.open(id);
    if (!open) return c.json({ error: "unknown folder" }, 404);
    let sub = built.get(open);
    if (!sub) {
      sub = rootRoutes(id, open, () => opts.roots.get(id) !== undefined);
      built.set(open, sub);
    }
    const url = new URL(c.req.url);
    url.pathname = url.pathname.replace(/^\/api\/[^/]+/, "") || "/";
    return sub.fetch(new Request(url, c.req.raw));
  });
  // Register routes above: one import at the top, one `routes.route(...)` line here.
  return routes;
}
