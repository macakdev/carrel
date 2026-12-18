import { expect, test } from "vitest";
import { ancestors, buildTree, hasChangedInside, visibleItems } from "../src/ui/tree-model.js";

const paths = ["a/x/1.md", "a/2.md", "b.md"];

test("nests in list order", () => {
  const root = buildTree(paths);
  expect(root.children.map((c) => `${c.kind}:${c.path}`)).toEqual(["dir:a", "file:b.md"]);
  const a = root.children[0];
  expect(a?.children.map((c) => c.path)).toEqual(["a/x", "a/2.md"]);
  expect(a?.children[0]?.children.map((c) => c.path)).toEqual(["a/x/1.md"]);
});

test("visible items skip the children of collapsed folders", () => {
  const root = buildTree(paths);
  expect(visibleItems(root, new Set()).map((n) => n.path)).toEqual(["a", "b.md"]);
  expect(visibleItems(root, new Set(["a"])).map((n) => n.path)).toEqual([
    "a",
    "a/x",
    "a/2.md",
    "b.md",
  ]);
});

test("a folder has a changed document inside at any depth", () => {
  const root = buildTree(paths);
  const a = root.children[0];
  const x = a?.children[0];
  if (!a || !x) throw new Error("tree shape");
  expect(hasChangedInside(a, new Set(["a/x/1.md"]))).toBe(true);
  expect(hasChangedInside(x, new Set(["a/x/1.md"]))).toBe(true);
  expect(hasChangedInside(a, new Set(["a/2.md"]))).toBe(true);
  expect(hasChangedInside(x, new Set(["a/2.md"]))).toBe(false);
  expect(hasChangedInside(a, new Set(["b.md"]))).toBe(false);
  expect(hasChangedInside(a, new Set())).toBe(false);
  expect(hasChangedInside(a, undefined)).toBe(false);
});

test("ancestors of a nested path", () => {
  expect(ancestors("a/x/1.md")).toEqual(["a", "a/x"]);
  expect(ancestors("b.md")).toEqual([]);
});
