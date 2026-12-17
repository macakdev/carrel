import { Hono } from "hono";
import type { SearchIndex } from "../search-index.js";

export function searchRoute(index: SearchIndex): Hono {
  const app = new Hono();
  app.get("/", async (c) => {
    const q = (c.req.query("q") ?? "").trim().slice(0, 200);
    return c.json(await index.search(q));
  });
  return app;
}
