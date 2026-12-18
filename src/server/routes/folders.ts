import { Hono } from "hono";
import type { Roots } from "../roots.js";

/** `GET /api/folders`: the folders this server holds, in the order they were added. */
export function foldersRoute(roots: Roots): Hono {
  const app = new Hono();
  app.get("/", (c) =>
    c.json({ folders: roots.list().map((r) => ({ id: r.id, name: r.name, path: r.shortPath })) }),
  );
  return app;
}
