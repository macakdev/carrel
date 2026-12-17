import { expect, test } from "vitest";
import { ancestors, buildTree, visibleItems } from "../src/ui/tree-model.js";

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

test("ancestors of a nested path", () => {
  expect(ancestors("a/x/1.md")).toEqual(["a", "a/x"]);
  expect(ancestors("b.md")).toEqual([]);
});
