import { readFile } from "node:fs/promises";
import { extname, resolve } from "node:path";
import { Hono } from "hono";
import { resolveInside } from "../jail.js";

const TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
};

/** Serves images inside the folder (read only, AD-03). Nothing is cached in memory (AD-05). */
export function assetRoute(root: string): Hono {
  const app = new Hono();
  const base = resolve(root);

  app.get("/", async (c) => {
    const path = c.req.query("path");
    if (path === undefined || path === "") return c.json({ error: "bad path" }, 400);
    const inside = await resolveInside(base, path);
    if (!inside.ok) return c.json({ error: inside.error }, inside.status);
    const type = TYPES[extname(path).toLowerCase()];
    if (!type) return c.json({ error: "not an image" }, 400);
    try {
      const bytes = await readFile(inside.real);
      return c.body(bytes, 200, {
        "content-type": type,
        "x-content-type-options": "nosniff",
        "content-security-policy": "sandbox",
        "cache-control": "no-store",
      });
    } catch {
      return c.json({ error: "not found" }, 404);
    }
  });

  return app;
}
