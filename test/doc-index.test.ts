import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { buildDocIndex } from "../src/core/doc-index.js";

function folder(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "carrel-index-"));
  for (const [f, body] of Object.entries(files)) {
    const p = join(root, f);
    mkdirSync(join(p, ".."), { recursive: true });
    writeFileSync(p, body);
  }
  return root;
}

test("link index: anchors stripped, links leaving the root ignored, IDs mapped", async () => {
  const root = folder({
    "a.md": "# A\n\n## Part\n\n[b](b.md#x) [out](../out.md) [web](https://x.test/)\n",
    "b.md": "# B\n\nSee R-003.\n",
  });
  const idx = await buildDocIndex(root, ["a.md", "b.md"]);
  expect([...(idx.links.outgoing.get("a.md") ?? [])]).toEqual(["b.md"]);
  expect([...(idx.links.incoming.get("b.md") ?? [])]).toEqual(["a.md"]);
  expect([...(idx.links.ids.get("R-003") ?? [])]).toEqual(["b.md"]);
  expect(idx.broken).toBe(0);
  expect(idx.docs.get("a.md")?.headings).toEqual([
    { level: 1, text: "A" },
    { level: 2, text: "Part" },
  ]);
});

test("title falls back to the file name", async () => {
  const root = folder({ "notes.md": "no heading here\n" });
  const idx = await buildDocIndex(root, ["notes.md"]);
  expect(idx.docs.get("notes.md")?.title).toBe("notes");
});

test("broken link is counted and in no map", async () => {
  const root = folder({ "a.md": "# A\n\n[m](missing.md)\n" });
  const idx = await buildDocIndex(root, ["a.md"]);
  expect(idx.broken).toBe(1);
  expect(idx.links.incoming.has("missing.md")).toBe(false);
  expect(idx.links.outgoing.get("a.md")?.size).toBe(0);
});

test("IDs: definitions, edges, ID map and unresolved count", async () => {
  const root = folder({
    "req.md": "# Requirements\n\n### R-013 ID references\n\nSee also AD-11 and its own R-013.\n",
    "arch.md": "# Architecture\n\n- AD-11 Minimal ID references\n",
    "a.md": "# A\n\nR-013, AD-11, R-999 and `R-013`.\n",
    "x.md": "# X\n\n## R-001\n",
    "y.md": "# Y\n\n## R-001\n",
    "z.md": "# Z\n\nR-001 is ambiguous.\n",
  });
  const paths = ["a.md", "arch.md", "req.md", "x.md", "y.md", "z.md"];
  const idx = await buildDocIndex(root, paths);
  expect(idx.defs.get("R-013")).toEqual([{ path: "req.md", anchor: "r-013-id-references" }]);
  expect(idx.defs.get("AD-11")).toEqual([{ path: "arch.md", anchor: "id-ad-11" }]);
  expect(idx.defs.get("R-001")?.map((d) => d.path)).toEqual(["x.md", "y.md"]);
  expect([...(idx.links.incoming.get("req.md") ?? [])]).toEqual(["a.md"]);
  expect([...(idx.links.incoming.get("arch.md") ?? [])].sort()).toEqual(["a.md", "req.md"]);
  expect([...(idx.links.outgoing.get("req.md") ?? [])]).toEqual(["arch.md"]);
  expect([...(idx.links.incoming.get("x.md") ?? [])]).toEqual(["z.md"]);
  expect([...(idx.links.incoming.get("y.md") ?? [])]).toEqual(["z.md"]);
  expect([...(idx.links.ids.get("R-013") ?? [])].sort()).toEqual(["a.md", "req.md"]);
  expect(idx.unresolvedIds).toBe(1);
  expect(idx.broken).toBe(0);
});

test("product-style fixture: IDs resolve, unknown ones are unresolved, one is ambiguous", async () => {
  const dir = join(import.meta.dirname, "..", "e2e", "fixtures", "ids");
  const paths = ["README.md", "decisions.md", "old/requirements.md", "requirements.md"];
  const idx = await buildDocIndex(dir, paths);
  expect(idx.defs.get("R-013")?.map((d) => d.path)).toEqual(["requirements.md"]);
  expect(idx.defs.get("AD-11")?.[0]?.anchor).toBe("ad-11-minimal-id-references");
  expect(idx.defs.get("D-04")?.[0]?.anchor).toBe("id-d-04");
  expect(idx.defs.get("R-001")?.map((d) => d.path)).toEqual([
    "old/requirements.md",
    "requirements.md",
  ]);
  // R-999 in README.md, R-012 and AD-03 in requirements.md
  expect(idx.unresolvedIds).toBe(3);
  expect([...(idx.links.incoming.get("decisions.md") ?? [])].sort()).toEqual([
    "README.md",
    "requirements.md",
  ]);
});
