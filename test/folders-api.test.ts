import { afterEach, expect, test } from "vitest";
import { appOver, makeFolder } from "./two-folders.js";

const closers: Array<() => Promise<void>> = [];
afterEach(async () => {
  for (const c of closers.splice(0)) await c();
});

function two(sameName = false) {
  const a = makeFolder("alpha", {
    "README.md":
      "# Alpha\n\n## R-11 Same heading\n\n## R-12 Two\n\n## R-13 Three\n\nSee [r](other.md) and R-11.\n\nneedle-a\n",
    "other.md": "# Other A\n\n[back](README.md)\n",
    "dup.md": "# Dup A\n\nsharedword\n",
  });
  const b = makeFolder(sameName ? "alpha" : "beta", {
    "README.md":
      "# Beta\n\n## R-11 Same heading\n\n## R-12 Two\n\n## R-13 Three\n\nSee R-11.\n\nneedle-b\n",
    "dup.md": "# Dup B\n\nsharedword\n",
  });
  const x = appOver(a, b);
  closers.push(() => x.roots.close());
  return { a, b, ...x };
}

test("Two folders: /api/folders lists both with a shortened path", async () => {
  const { get } = two();
  const body = (await (await get("/api/folders")).json()) as {
    folders: { id: string; name: string; path: string; rootId: string }[];
  };
  expect(body.folders.map((f) => f.id)).toEqual(["alpha", "beta"]);
  expect(body.folders[0]?.name).toBe("alpha");
  expect(body.folders[0]?.path).toMatch(/alpha$/);
  const tree = (await (await get("/api/beta/tree")).json()) as { rootId: string };
  expect(body.folders[1]?.rootId).toBe(tree.rootId);
  expect(body.folders[0]?.rootId).not.toBe(tree.rootId);
});

test("Same name twice: the second folder gets -2", async () => {
  const { get } = two(true);
  const body = (await (await get("/api/folders")).json()) as { folders: { id: string }[] };
  expect(body.folders.map((f) => f.id)).toEqual(["alpha", "alpha-2"]);
  const d = (await (await get("/api/alpha-2/doc?path=README.md")).json()) as { title: string };
  expect(d.title).toBe("Beta");
});

test("Unknown folder: 404 for the API", async () => {
  const { get } = two();
  expect((await get("/api/gamma/tree")).status).toBe(404);
});

test("Old URL: /<path> and / redirect to the first folder; a folder URL serves the page", async () => {
  const { get } = two();
  const r = await get("/README.md?x=1");
  expect(r.status).toBe(302);
  expect(r.headers.get("location")).toBe("/alpha/README.md?x=1");
  const root = await get("/");
  expect(root.status).toBe(302);
  expect(root.headers.get("location")).toBe("/alpha/");
  // A known folder is not redirected (the page shell is served; this test's UI folder is empty).
  expect((await get("/beta/README.md")).status).not.toBe(302);
});

test("GET only: a POST to the folder routes is refused", async () => {
  const { get } = two();
  expect((await get("/api/folders", { method: "POST" })).status).toBe(405);
  expect((await get("/api/alpha/doc", { method: "POST" })).status).toBe(405);
});

test("Same ID in two folders: each folder shows its own definition and links", async () => {
  const { get } = two();
  const a = (await (await get("/api/alpha/doc?path=README.md")).json()) as { html: string };
  const b = (await (await get("/api/beta/doc?path=README.md")).json()) as { html: string };
  expect(a.html).toContain('href="/alpha/README.md#r-11-same-heading"');
  expect(b.html).toContain('href="/beta/README.md#r-11-same-heading"');
  expect(a.html).not.toContain("/beta/");
  expect(b.html).not.toContain("/alpha/");
  expect(a.html).toContain('href="/alpha/other.md"');
});

test("Linked from stays in the folder: same file name in both, each lists its own", async () => {
  const { get } = two();
  const a = (await (await get("/api/alpha/doc?path=other.md&linked=only")).json()) as {
    linkedFrom: { path: string }[];
  };
  expect(a.linkedFrom.map((e) => e.path)).toEqual(["README.md"]);
  const b = (await (await get("/api/beta/doc?path=README.md&linked=only")).json()) as {
    linkedFrom: { path: string }[];
  };
  expect(b.linkedFrom).toEqual([]);
});

test("Search within the folder: needle-a is found in alpha only; a shared word in each", async () => {
  const { get } = two();
  const q = async (id: string, text: string) =>
    ((await (await get(`/api/${id}/search?q=${text}`)).json()) as { results: { path: string }[] })
      .results;
  expect((await q("alpha", "needle-a")).length).toBeGreaterThan(0);
  expect(await q("beta", "needle-a")).toEqual([]);
  expect((await q("beta", "needle-b")).length).toBeGreaterThan(0);
  expect((await q("alpha", "sharedword")).map((r) => r.path)).toEqual(["dup.md"]);
  expect((await q("beta", "sharedword")).map((r) => r.path)).toEqual(["dup.md"]);
});

test("images carry the folder in their URL", async () => {
  const a = makeFolder("img", {
    "a.md": "![x](p.svg)",
    "p.svg": "<svg xmlns='http://www.w3.org/2000/svg'/>",
  });
  const x = appOver(a);
  closers.push(() => x.roots.close());
  const d = (await (await x.get("/api/img/doc?path=a.md")).json()) as { html: string };
  expect(d.html).toContain('src="/api/img/asset?path=p.svg"');
});

const PAGE = { host: "127.0.0.1:4747", origin: "http://127.0.0.1:4747", "x-carrel": "1" };

test("Remove: the folder leaves the list and stops answering, the other keeps working", async () => {
  const { app, get, roots, b } = two();
  expect((await get("/api/beta/doc?path=README.md")).status).toBe(200);
  let told = 0;
  roots.onChange(() => told++);
  const res = await app.request("/api/folders/beta/remove", { method: "POST", headers: PAGE });
  expect(res.status).toBe(200);
  expect(told).toBe(1);
  expect(roots.list().map((r) => r.id)).toEqual(["alpha"]);
  expect((await get("/api/beta/doc?path=README.md")).status).toBe(404);
  expect((await get("/api/alpha/doc?path=README.md")).status).toBe(200);

  // Added again, it is served afresh under the same id
  expect(roots.add(b).id).toBe("beta");
  const again = (await (await get("/api/beta/doc?path=README.md")).json()) as { title: string };
  expect(again.title).toBe("Beta");
});

test("Remove: unknown and last folder are refused", async () => {
  const { app } = two();
  const remove = (id: string) =>
    app.request(`/api/folders/${id}/remove`, { method: "POST", headers: PAGE });
  expect((await remove("nope")).status).toBe(404);
  expect((await remove("alpha")).status).toBe(200);
  expect((await remove("beta")).status).toBe(409);
});

test("Actions only from a page of this server", async () => {
  const { app, roots } = two();
  const post = (path: string, headers: Record<string, string>, method = "POST") =>
    app.request(path, { method, headers });
  const { origin, "x-carrel": mark, host } = PAGE;
  for (const headers of [
    { host },
    { host, origin },
    { host, "x-carrel": mark },
    { host, "x-carrel": mark, origin: "null" },
    { host, "x-carrel": mark, origin: "https://evil.example" },
    { host, "x-carrel": mark, origin: "http://127.0.0.1:3000" },
    { host, "x-carrel": mark, origin: "http://localhost:4747" },
  ] as Record<string, string>[]) {
    expect((await post("/api/folders/beta/remove", headers)).status).toBe(403);
    expect((await post("/api/session/stop", headers)).status).toBe(403);
  }
  const evil = { ...PAGE, host: "evil.example", origin: "http://evil.example" };
  expect((await post("/api/folders/beta/remove", evil)).status).toBe(403);
  // A preflight gets no permission, and no other method or path is opened
  const preflight = await post("/api/folders/beta/remove", PAGE, "OPTIONS");
  expect(preflight.status).toBe(405);
  expect(preflight.headers.get("access-control-allow-origin")).toBeNull();
  for (const path of ["/", "/api/folders", "/api/alpha/doc", "/api/folders/beta/remove/x"])
    expect((await post(path, PAGE)).status).toBe(405);
  expect((await post("/api/folders/beta/remove", PAGE, "DELETE")).status).toBe(405);
  expect(roots.list()).toHaveLength(2);
});
