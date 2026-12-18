import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { expect, test } from "vitest";
import { createApp } from "../src/server/app.js";
import { idOf } from "./folder-id.js";

function folder(files: string[]): string {
  const root = mkdtempSync(join(tmpdir(), "carrel-tree-"));
  for (const f of files) {
    const p = join(root, f);
    mkdirSync(join(p, ".."), { recursive: true });
    writeFileSync(p, "x");
  }
  return root;
}

async function tree(root: string) {
  const app = createApp({ root, uiDir: root });
  const res = await app.request(`/api/${idOf(root)}/tree`, { headers: { host: "127.0.0.1" } });
  return { status: res.status, body: (await res.json()) as { name: string; paths: string[] } };
}

test("folders first, then files by name, .markdown included", async () => {
  const root = folder(["b.md", "a/z.md", "a.markdown"]);
  const { status, body } = await tree(root);
  expect(status).toBe(200);
  expect(body.name).toBe(basename(root));
  expect(body.paths).toEqual(["a/z.md", "a.markdown", "b.md"]);
});

test("skips .git, node_modules and dot folders", async () => {
  const root = folder([".git/x.md", "node_modules/y.md", ".hidden/z.md", "ok.md"]);
  expect((await tree(root)).body.paths).toEqual(["ok.md"]);
});

test("a folder without Markdown answers an empty list", async () => {
  const root = folder(["data.json"]);
  expect((await tree(root)).body.paths).toEqual([]);
});

test("Root id and times", async () => {
  const root = folder(["a.md", "b/c.md"]);
  const { body } = await tree(root);
  const b = body as unknown as { rootId: string; paths: string[]; mtimes: number[] };
  expect(b.rootId).toMatch(/^[0-9a-f]{16}$/);
  expect(b.mtimes).toHaveLength(b.paths.length);
  expect(b.mtimes.every((m) => m > 0)).toBe(true);
  expect((await tree(root)).body).toMatchObject({ rootId: b.rootId });
});

test("Two folders, two root ids", async () => {
  const one = ((await tree(folder(["a.md"]))).body as unknown as { rootId: string }).rootId;
  const two = ((await tree(folder(["a.md"]))).body as unknown as { rootId: string }).rootId;
  expect(one).not.toBe(two);
});

test("the folder is not changed", async () => {
  const root = folder(["a.md"]);
  await tree(root);
  const again = await tree(root);
  expect(again.body.paths).toEqual(["a.md"]);
});
