import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { createSearchIndex } from "../src/server/search-index.js";
import type { Batch } from "../src/server/watch/watcher.js";

function folder(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "carrel-search-"));
  for (const [f, body] of Object.entries(files)) {
    const p = join(root, f);
    mkdirSync(join(p, ".."), { recursive: true });
    writeFileSync(p, body);
  }
  return root;
}

const FILES = {
  "guide/install.md":
    "# Install\n\nRun the installer first.\n\n## Troubleshooting\n\nIf the harbor refuses, restart the daemon quietly.\n",
  "notes.md": "# Notes\n\nNothing here but zephyr and harbor.\n",
  "plan.md": "# Plan\n\n## Rollout\n\nShip it.\n\n## Rollout\n\nShip it again.\n",
};

test("kinds: file, heading and text with a context line", async () => {
  const idx = createSearchIndex(folder(FILES));
  const file = await idx.search("install");
  expect(file.docs).toBe(3);
  expect(file.results[0]).toMatchObject({
    kind: "heading",
    path: "guide/install.md",
    anchor: "install",
  });

  const head = await idx.search("troubleshooting");
  expect(head.results[0]).toMatchObject({ kind: "heading", anchor: "troubleshooting" });

  const text = await idx.search("daemon");
  expect(text.results[0]).toMatchObject({
    kind: "text",
    path: "guide/install.md",
    anchor: "troubleshooting",
  });
  expect(text.results[0]?.context).toContain("daemon");

  const name = await idx.search("guide");
  expect(name.results[0]).toMatchObject({ kind: "file", path: "guide/install.md", anchor: "" });
});

test("terms are ANDed and match by prefix", async () => {
  const idx = createSearchIndex(folder(FILES));
  expect((await idx.search("zephyr harbor")).results.map((r) => r.path)).toEqual(["notes.md"]);
  expect((await idx.search("zephyr daemon")).results).toEqual([]);
  expect((await idx.search("troublesh")).results).toHaveLength(1);
});

test("empty query gives no results", async () => {
  const idx = createSearchIndex(folder(FILES));
  const a = await idx.search("   ");
  expect(a.results).toEqual([]);
  expect(a.docs).toBe(3);
});

test("a watcher batch patches changed, added and removed files", async () => {
  const root = folder(FILES);
  let listener: ((b: Batch) => Promise<void> | void) | undefined;
  const watcher = {
    ready: Promise.resolve(),
    subscribe: (l: typeof listener) => {
      listener = l;
      return () => {};
    },
    close: async () => {},
  };
  const idx = createSearchIndex(root, watcher as never);
  expect((await idx.search("zephyr")).results).toHaveLength(1);

  writeFileSync(join(root, "notes.md"), "# Notes\n\nNow about quasar.\n");
  writeFileSync(join(root, "new.md"), "# Fresh\n\nPulsar story.\n");
  rmSync(join(root, "plan.md"));
  await listener?.({
    paths: ["new.md", "notes.md", "plan.md"],
    changed: ["notes.md"],
    added: ["new.md"],
    removed: ["plan.md"],
    tree: true,
  });
  expect((await idx.search("zephyr")).results).toEqual([]);
  expect((await idx.search("quasar")).results[0]?.path).toBe("notes.md");
  expect((await idx.search("pulsar")).results[0]?.path).toBe("new.md");
  expect((await idx.search("rollout")).results).toEqual([]);
  expect((await idx.search("pulsar")).docs).toBe(3);
});
