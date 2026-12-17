import { basename, resolve } from "node:path";
import { Hono } from "hono";
import { scan } from "../../core/scan.js";

export function treeRoute(root: string): Hono {
  const app = new Hono();
  const base = resolve(root);

  app.get("/", async (c) => {
    const paths = await scan(base).catch(() => [] as string[]);
    return c.json({ name: basename(base), paths });
  });

  return app;
}
