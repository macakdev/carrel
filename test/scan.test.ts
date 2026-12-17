import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { scan } from "../src/core/scan.js";

function tree(files: string[]): string {
  const root = mkdtempSync(join(tmpdir(), "carrel-scan-"));
  for (const f of files) {
    const p = join(root, f);
    mkdirSync(join(p, ".."), { recursive: true });
    writeFileSync(p, "x");
  }
  return root;
}

test("ignores dot directories and node_modules", async () => {
  const root = tree([".git/a.md", ".hidden/b.md", "node_modules/c.md", "ok.md"]);
  expect(await scan(root)).toEqual(["ok.md"]);
});

test("subfolders first, then files, in code-unit order", async () => {
  const root = tree(["b.md", "a.md", "z/one.md", "B/two.md", "Z.md"]);
  expect(await scan(root)).toEqual(["B/two.md", "z/one.md", "Z.md", "a.md", "b.md"]);
});

test("keeps .md and .markdown only", async () => {
  const root = tree(["a.md", "b.markdown", "c.MD", "d.txt", "e.json"]);
  expect(await scan(root)).toEqual(["a.md", "b.markdown", "c.MD"]);
});

test("does not follow symlinks", async () => {
  const outside = tree(["secret.md"]);
  const root = tree(["a.md"]);
  symlinkSync(outside, join(root, "link"));
  symlinkSync(join(outside, "secret.md"), join(root, "s.md"));
  expect(await scan(root)).toEqual(["a.md"]);
});

test("skips .git and lists .markdown", async () => {
  const root = tree([".git/a.md", "b.markdown", "c.md"]);
  expect(await scan(root)).toEqual(["b.markdown", "c.md"]);
});

test("tree order across two levels", async () => {
  const root = tree(["a/x/1.md", "a/2.md", "b.md"]);
  expect(await scan(root)).toEqual(["a/x/1.md", "a/2.md", "b.md"]);
});
