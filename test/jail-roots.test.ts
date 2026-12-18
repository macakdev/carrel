import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { appOver, HOST, makeFolder } from "./two-folders.js";

const closers: Array<() => Promise<void>> = [];
afterEach(async () => {
  for (const c of closers.splice(0)) await c();
});

function setup() {
  const a = makeFolder("a", {
    "a.md": "# A",
    "pic.svg": "<svg xmlns='http://www.w3.org/2000/svg'/>",
  });
  const b = makeFolder("b", {
    "b.md": "TOP-SECRET-B",
    "img.svg": "<svg xmlns='http://www.w3.org/2000/svg'/>",
  });
  const x = appOver(a, b);
  closers.push(() => x.roots.close());
  return { a, b, ...x };
}

test("Escape into another root: ../b/b.md on a is refused", async () => {
  const { get } = setup();
  for (const p of ["../b/b.md", "..%2Fb%2Fb.md", "../../b/b.md"]) {
    const res = await get(`/api/a/doc?path=${p.startsWith("..%") ? p : encodeURIComponent(p)}`);
    expect(res.status, p).toBeGreaterThanOrEqual(400);
    expect(await res.text()).not.toContain("TOP-SECRET");
  }
});

test("a path that exists only in the other root is not found", async () => {
  const { get } = setup();
  expect((await get("/api/a/doc?path=b.md")).status).toBe(404);
  expect((await get("/api/b/doc?path=b.md")).status).toBe(200);
});

test("Asset across roots: an image of b is not served by a", async () => {
  const { get } = setup();
  expect((await get("/api/a/asset?path=img.svg")).status).toBe(404);
  expect(
    (await get(`/api/a/asset?path=${encodeURIComponent("../b/img.svg")}`)).status,
  ).toBeGreaterThanOrEqual(400);
  expect((await get("/api/b/asset?path=img.svg")).status).toBe(200);
});

test("a symlink in a that points into b is refused", async () => {
  const { a, b, get } = setup();
  symlinkSync(join(b, "b.md"), join(a, "link.md"));
  mkdirSync(join(a, "d"));
  symlinkSync(b, join(a, "d", "out"));
  writeFileSync(join(a, "x.md"), "x");
  for (const p of ["link.md", "d/out/b.md"]) {
    const res = await get(`/api/a/doc?path=${encodeURIComponent(p)}`);
    expect(res.status, p).toBeGreaterThanOrEqual(400);
    expect(await res.text()).not.toContain("TOP-SECRET");
  }
});

test("an unknown folder is 404 and the request never builds a root", async () => {
  const { get } = setup();
  expect((await get("/api/zzz/doc")).status).toBe(404);
  expect(HOST.host).toBe("127.0.0.1");
});
