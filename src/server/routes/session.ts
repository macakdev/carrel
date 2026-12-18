import { Hono } from "hono";
import type { Roots } from "../roots.js";
import type { Session } from "../session/session.js";

/**
 * `GET /api/session` tells a repeat run which folders this server holds and how many pages are connected;
 * `GET /api/session/focus` also sends them the `focus` event. Loopback only (the app checks the Host),
 * nothing is written. The app answers GET only, so the focus request is a GET (AD-08).
 */
export function sessionRoute(session: Session, roots: Roots): Hono {
  const app = new Hono();
  app.get("/", (c) =>
    c.json({
      pid: process.pid,
      clients: session.count(),
      folders: roots.list().map((r) => ({ id: r.id, path: r.path })),
    }),
  );
  app.get("/focus", (c) => c.json({ clients: session.focus() }));
  return app;
}
