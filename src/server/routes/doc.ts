import { readFile, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { Hono } from "hono";
import { type Context, contextOf } from "../../core/backlinks.js";
import { type DocIndex, parseDoc } from "../../core/doc-index.js";
import { wordCount } from "../../core/doc-meta.js";
import { firstDoc } from "../../core/first-doc.js";
import { hasId } from "../../core/id-refs.js";
import { idTargets } from "../../core/links.js";
import { outlineOf, renderMarkdown } from "../../core/render.js";
import { isMarkdown, scan } from "../../core/scan.js";
import type { IdIndex } from "../id-index.js";
import { resolveInside } from "../jail.js";

/** Most entries `linkedFrom` holds; `linkedFromTotal` gives the full count. */
const LINKED_MAX = 50;

interface LinkedEntry {
  path: string;
  title: string;
  context: Context;
}

/** Documents that link to `rel` by Markdown link or ID reference, in tree order, with a context line each. */
async function linkedFrom(
  base: string,
  index: DocIndex,
  rel: string,
): Promise<{ linkedFrom: LinkedEntry[]; linkedFromTotal: number }> {
  const from = [...(index.links.incoming.get(rel) ?? [])].filter((p) => p !== rel);
  from.sort((a, b) => (index.order.get(a) ?? 0) - (index.order.get(b) ?? 0));
  const targetIds = new Set((index.docDefs.get(rel) ?? []).map((d) => d.id));
  const entries = await Promise.all(
    from.slice(0, LINKED_MAX).map(async (p): Promise<LinkedEntry> => {
      const src = await readFile(join(base, p), "utf8").catch(() => "");
      return {
        path: p,
        title: index.docs.get(p)?.title ?? p,
        context: contextOf(src, p, rel, targetIds) ?? { before: "", text: "", after: "" },
      };
    }),
  );
  return { linkedFrom: entries, linkedFromTotal: from.length };
}

export function docRoute(root: string, ids: IdIndex, folder?: string): Hono {
  const app = new Hono();
  const base = resolve(root);

  app.get("/", async (c) => {
    let path = c.req.query("path");
    if (path === undefined || path === "") {
      const first = firstDoc(await scan(base).catch(() => []));
      if (!first) return c.json({ error: "no markdown" }, 404);
      path = first;
    }
    const inside = await resolveInside(base, path);
    if (!inside.ok) return c.json({ error: inside.error }, inside.status);
    if (!isMarkdown(path)) return c.json({ error: "not markdown" }, 400);
    try {
      const mode = c.req.query("linked");
      if (mode === "only") {
        const index = await ids.get();
        return c.json({ path: inside.rel, ...(await linkedFrom(base, index, inside.rel)) });
      }
      const src = await readFile(inside.real, "utf8");
      const ok = new Set<string>();
      const info = parseDoc(inside.rel, src);
      const targets = new Set(info.links.map((l) => l.target));
      await Promise.all(
        [...targets].map(async (t) => {
          if (isMarkdown(t) && (await resolveInside(base, t)).ok) ok.add(t);
        }),
      );
      const wantLinked = mode !== "0";
      const index = wantLinked || hasId(src) ? await ids.get().catch(() => null) : null;
      const linked = wantLinked && index ? await linkedFrom(base, index, inside.rel) : {};
      return c.json({
        ...linked,
        path: inside.rel,
        title: info.title,
        mtime: (await stat(inside.real)).mtimeMs,
        words: wordCount(src),
        linksOut: targets.size,
        html: renderMarkdown(src, inside.rel, {
          exists: (p) => ok.has(p),
          ids: index ? (id) => idTargets(index, id) : undefined,
          folder,
        }),
        outline: outlineOf(src),
      });
    } catch {
      return c.json({ error: "not found" }, 404);
    }
  });

  return app;
}
