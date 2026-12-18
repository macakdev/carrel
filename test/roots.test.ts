import { mkdirSync, mkdtempSync, realpathSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { createRoots, shorten } from "../src/server/roots.js";
import { makeFolder } from "./two-folders.js";

const closers: Array<() => Promise<void>> = [];
afterEach(async () => {
  for (const c of closers.splice(0)) await c();
});

test("ids follow the folder name; a repeat name gets -2, -3; a real path is held once", () => {
  const roots = createRoots();
  const a = makeFolder("docs", { "a.md": "# A" });
  const b = makeFolder("docs", { "b.md": "# B" });
  const c = makeFolder("docs", { "c.md": "# C" });
  expect(roots.add(a).id).toBe("docs");
  expect(roots.add(b).id).toBe("docs-2");
  expect(roots.add(c).id).toBe("docs-3");
  const link = join(mkdtempSync(join(tmpdir(), "carrel-link-")), "again");
  symlinkSync(a, link);
  expect(roots.add(link).id).toBe("docs");
  expect(roots.list()).toHaveLength(3);
  expect(roots.get("docs")?.path).toBe(realpathSync(a));
});

test("the names api and assets are reserved", () => {
  const roots = createRoots();
  expect(roots.add(makeFolder("api", {})).id).toBe("api-2");
  expect(roots.add(makeFolder("assets", {})).id).toBe("assets-2");
});

test("shorten writes the home folder as ~", () => {
  expect(shorten("/h/me/x", "/h/me")).toBe("~/x");
  expect(shorten("/h/me", "/h/me")).toBe("~");
  expect(shorten("/o/x", "/h/me")).toBe("/o/x");
});

test("a root is not built until it is opened, and only once", async () => {
  const roots = createRoots();
  closers.push(() => roots.close());
  const a = roots.add(makeFolder("a", { "a.md": "# A" }));
  const b = roots.add(makeFolder("b", { "b.md": "# B" }));
  expect(await roots.open("nope")).toBeUndefined();
  const first = await roots.open(a.id);
  expect(first).toBeDefined();
  expect(await roots.open(a.id)).toBe(first);
  expect(roots.get(b.id)).toBeDefined();
  const seen: string[] = [];
  roots.onBatch((id) => void seen.push(id));
  mkdirSync(join(a.path, "sub"));
  await new Promise((r) => setTimeout(r, 400));
  expect(seen.every((id) => id === "a")).toBe(true);
});

test("onChange fires when a folder is added", () => {
  const roots = createRoots();
  let n = 0;
  roots.onChange(() => void n++);
  const f = makeFolder("x", {});
  roots.add(f);
  roots.add(f);
  expect(n).toBe(1);
});
