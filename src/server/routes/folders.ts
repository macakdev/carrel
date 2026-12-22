import { Hono } from "hono";
import { type Roots, rootIdOf } from "../roots.js";

/**
 * `GET /api/folders`: the folders this server holds, in the order they were added.
 * `POST /api/folders/<id>/remove` stops serving one; the files stay (AD-38, guarded in `actions.ts`).
 */
export function foldersRoute(roots: Roots): Hono {
  const app = new Hono();
  app.get("/", (c) =>
    c.json({
      folders: roots
        .list()
        .map((r) => ({ id: r.id, name: r.name, path: r.shortPath, rootId: rootIdOf(r.path) })),
    }),
  );
  app.post("/:id/remove", (c) => {
    const id = c.req.param("id");
    if (!roots.get(id)) return c.json({ error: "unknown folder" }, 404);
    if (!roots.remove(id)) return c.json({ error: "the last folder cannot be removed" }, 409);
    return c.json({ removed: id });
  });
  return app;
}
