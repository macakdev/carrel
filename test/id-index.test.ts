import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { createIdIndex } from "../src/server/id-index.js";

test("the index is shared for five seconds and rebuilt after that", async () => {
  const root = mkdtempSync(join(tmpdir(), "carrel-idx-"));
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, "a.md"), "### R-1 One\n");
  let t = 1000;
  const idx = createIdIndex(root, () => t);
  const first = await idx.get();
  expect(first.defs.has("R-1")).toBe(true);

  writeFileSync(join(root, "b.md"), "### R-2 Two\n");
  t += 4999;
  expect(await idx.get()).toBe(first);
  expect((await idx.get()).defs.has("R-2")).toBe(false);

  t += 2;
  const second = await idx.get();
  expect(second).not.toBe(first);
  expect(second.defs.has("R-2")).toBe(true);
});

test("a watched index is patched per batch, never expires, and equals a fresh build", async () => {
  const { mkdtempSync: mk, writeFileSync: wr, rmSync: rm } = await import("node:fs");
  const { buildDocIndex } = await import("../src/core/doc-index.js");
  const { scan } = await import("../src/core/scan.js");
  const root = mk(join(tmpdir(), "carrel-idx-w-"));
  wr(join(root, "a.md"), "# A\n\nSee [B](b.md).\n");
  wr(join(root, "b.md"), "# B\n");
  let listener: ((b: unknown) => Promise<void> | void) | undefined;
  const watcher = {
    ready: Promise.resolve(),
    subscribe: (l: typeof listener) => {
      listener = l;
      return () => {};
    },
    close: async () => {},
  };
  let t = 0;
  const idx = createIdIndex(root, () => t, watcher as never);
  const first = await idx.get();
  expect([...(first.links.incoming.get("b.md") ?? [])]).toEqual(["a.md"]);

  t += 60_000;
  expect(await idx.get()).toBe(first);

  wr(join(root, "a3.md"), "# A3\n\nAlso [B](b.md) and R-9.\n");
  wr(join(root, "req.md"), "### R-9 Nine\n");
  await listener?.({ paths: ["a3.md", "req.md"] });
  const after = await idx.get();
  expect(after).not.toBe(first);
  expect([...(after.links.incoming.get("b.md") ?? [])].sort()).toEqual(["a.md", "a3.md"]);
  expect(after.defs.has("R-9")).toBe(true);

  rm(join(root, "a.md"));
  wr(join(root, "b.md"), "# B changed\n");
  await listener?.({ paths: ["a.md", "b.md"] });
  const fresh = await buildDocIndex(root, await scan(root));
  const patched = await idx.get();
  expect(patched.docs.get("b.md")?.title).toBe("B changed");
  expect([...patched.docs.keys()].sort()).toEqual([...fresh.docs.keys()].sort());
  expect([...patched.order.keys()]).toEqual([...fresh.order.keys()]);
  expect(patched.broken).toBe(fresh.broken);
  expect(patched.unresolvedIds).toBe(fresh.unresolvedIds);
  expect([...(patched.links.incoming.get("b.md") ?? [])]).toEqual(["a3.md"]);
});
