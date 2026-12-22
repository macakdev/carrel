import { Hono } from "hono";
import type { Roots } from "../roots.js";
import type { Session } from "../session/session.js";

const FLUSH_MS = 100;

/**
 * `GET /api/session` tells a repeat run which folders this server holds and how many pages are connected;
 * `GET /api/session/focus` also sends them the `focus` event. Loopback only (the app checks the Host),
 * nothing is written; the focus request is a GET (AD-08).
 * `POST /api/session/stop` tells every page and then ends the server (AD-38, guarded in `actions.ts`).
 */
export function sessionRoute(session: Session, roots: Roots, stop?: () => void): Hono {
  const app = new Hono();
  app.get("/", (c) =>
    c.json({
      pid: process.pid,
      clients: session.count(),
      folders: roots.list().map((r) => ({ id: r.id, path: r.path })),
    }),
  );
  app.get("/focus", (c) => c.json({ clients: session.focus() }));
  if (stop)
    app.post("/stop", (c) => {
      session.broadcast("stopped");
      // The answer and the event leave first; closing the server drops every connection.
      setTimeout(stop, FLUSH_MS);
      return c.json({ stopped: true });
    });
  return app;
}
