import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { type Batch, createWatcher, type Watcher } from "../src/server/watch/watcher.js";

const open: Watcher[] = [];
afterEach(async () => {
  for (const w of open.splice(0)) await w.close();
});

async function start(files: Record<string, string> = {}, batchMs?: number) {
  const root = mkdtempSync(join(tmpdir(), "carrel-watch-"));
  for (const [f, body] of Object.entries(files)) {
    mkdirSync(join(root, f, ".."), { recursive: true });
    writeFileSync(join(root, f), body);
  }
  const w = createWatcher(root, { batchMs });
  open.push(w);
  await w.ready;
  // `ready` comes when the folders are read; the per-file watches follow a little later, and a
  // write before that is reported as "added" instead of "changed". Under load that is visible.
  await new Promise((r) => setTimeout(r, 250));
  const batches: Batch[] = [];
  w.subscribe((b) => {
    batches.push(b);
  });
  return { root, batches };
}

async function until(fn: () => boolean, ms = 10_000): Promise<void> {
  const end = Date.now() + ms;
  while (!fn()) {
    if (Date.now() > end) throw new Error("timed out");
    await new Promise((r) => setTimeout(r, 10));
  }
}

const quiet = () => new Promise((r) => setTimeout(r, 400));

test("a burst of writes to one file is one batch that names it and leaves the tree alone", async () => {
  // A wide window: on a busy machine the three events can arrive tens of milliseconds apart.
  const { root, batches } = await start({ "a.md": "# A\n" }, 500);
  for (let i = 0; i < 3; i++) writeFileSync(join(root, "a.md"), `# A ${i}\n`);
  await until(() => batches.length > 0);
  await new Promise((r) => setTimeout(r, 800));
  expect(batches.map((b) => b.paths)).toEqual([["a.md"]]);
  expect(batches).toHaveLength(1);
  expect(batches[0]?.changed).toEqual(["a.md"]);
  expect(batches[0]?.tree).toBe(false);
});

test("a new file and a removed file change the tree", async () => {
  const { root, batches } = await start({ "old.md": "# Old\n" });
  mkdirSync(join(root, "notes"));
  writeFileSync(join(root, "notes", "new.md"), "# New\n");
  await until(() => batches.some((b) => b.paths.includes("notes/new.md")));
  const added = batches.find((b) => b.paths.includes("notes/new.md"));
  expect(added?.added).toEqual(["notes/new.md"]);
  expect(added?.tree).toBe(true);

  rmSync(join(root, "old.md"));
  await until(() => batches.some((b) => b.removed.includes("old.md")));
  expect(batches.find((b) => b.removed.includes("old.md"))?.tree).toBe(true);
});

test("a rename is a removal and an addition", async () => {
  const { root, batches } = await start({ "a.md": "# A\n" });
  renameSync(join(root, "a.md"), join(root, "b.md"));
  await until(
    () =>
      batches.some((b) => b.paths.includes("b.md")) &&
      batches.some((b) => b.paths.includes("a.md")),
  );
  const all = batches.flatMap((b) => b.paths);
  expect(all).toContain("a.md");
  expect(all).toContain("b.md");
  expect(batches.some((b) => b.tree)).toBe(true);
});

test("ignored folders, hidden folders and other file types make no batch", async () => {
  const { root, batches } = await start({ "a.md": "# A\n" });
  mkdirSync(join(root, "node_modules"));
  mkdirSync(join(root, ".hidden"));
  writeFileSync(join(root, "node_modules", "x.md"), "x");
  writeFileSync(join(root, ".hidden", "y.md"), "y");
  writeFileSync(join(root, "image.png"), "p");
  writeFileSync(join(root, "notes.txt"), "t");
  await quiet();
  expect(batches.flatMap((b) => b.paths)).toEqual([]);
  rmSync(join(root, "notes.txt"));
  await quiet();
  expect(batches.flatMap((b) => b.paths)).toEqual([]);
});

test("an unsubscribed listener hears nothing more", async () => {
  const root = mkdtempSync(join(tmpdir(), "carrel-watch-"));
  writeFileSync(join(root, "a.md"), "# A\n");
  const w = createWatcher(root);
  open.push(w);
  await w.ready;
  let n = 0;
  const off = w.subscribe(() => {
    n++;
  });
  off();
  writeFileSync(join(root, "a.md"), "# changed\n");
  await quiet();
  expect(n).toBe(0);
});
