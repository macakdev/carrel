import { stat } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { Hono } from "hono";
import { scan } from "../../core/scan.js";
import { rootIdOf } from "../roots.js";

async function mtimesOf(base: string, paths: string[]): Promise<number[]> {
  const out: number[] = new Array(paths.length).fill(0);
  for (let i = 0; i < paths.length; i += 64) {
    await Promise.all(
      paths.slice(i, i + 64).map(async (p, j) => {
        out[i + j] = await stat(join(base, p)).then(
          (s) => s.mtimeMs,
          () => 0,
        );
      }),
    );
  }
  return out;
}

export function treeRoute(root: string): Hono {
  const app = new Hono();
  const base = resolve(root);

  app.get("/", async (c) => {
    const paths = await scan(base).catch(() => [] as string[]);
    return c.json({
      name: basename(base),
      rootId: rootIdOf(base),
      paths,
      mtimes: await mtimesOf(base, paths),
    });
  });

  return app;
}
