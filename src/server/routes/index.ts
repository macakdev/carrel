import { resolve } from "node:path";
import { Hono } from "hono";
import { createIdIndex } from "../id-index.js";
import { createSearchIndex } from "../search-index.js";
import type { Session } from "../session/session.js";
import type { Watcher } from "../watch/watcher.js";
import { assetRoute } from "./asset.js";
import { docRoute } from "./doc.js";
import { eventsRoute } from "./events.js";
import { searchRoute } from "./search.js";
import { sessionRoute } from "./session.js";
import { treeRoute } from "./tree.js";

const WARM_DELAY_MS = 2500;

export function createRoutes(opts: { root: string; watcher?: Watcher; session?: Session }): Hono {
  const routes = new Hono();
  const ids = createIdIndex(resolve(opts.root), undefined, opts.watcher);
  routes.route("/doc", docRoute(opts.root, ids));
  routes.route("/asset", assetRoute(opts.root));
  routes.route("/tree", treeRoute(opts.root));
  const search = createSearchIndex(resolve(opts.root), opts.watcher);
  routes.route("/search", searchRoute(search));
  // Build the search index once the first document has long been shown (AD-17, 2 s start target); a query asks for it earlier; unref'd so it never keeps a process alive.
  setTimeout(() => search.warm(), WARM_DELAY_MS).unref();
  if (opts.watcher) routes.route("/events", eventsRoute(opts.watcher, opts.session));
  if (opts.session) routes.route("/session", sessionRoute(opts.session));
  // Register routes above: one import at the top, one `routes.route(...)` line here.
  return routes;
}
