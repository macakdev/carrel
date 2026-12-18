import { expect, test } from "vitest";
import { countDiff, diffBlocks } from "../src/ui/block-diff.js";

test("Block diff: no change", () => {
  const d = diffBlocks(["a", "b"], ["a", "b"]);
  expect(d.status).toEqual(["same", "same"]);
  expect(d.removed).toEqual([]);
});

test("Block diff: a new block is added", () => {
  const d = diffBlocks(["a", "c"], ["a", "b", "c"]);
  expect(d.status).toEqual(["same", "added", "same"]);
  expect(countDiff(d)).toEqual({ added: 1, changed: 0, removed: 0 });
});

test("Block diff: a block with other text at the same position is changed", () => {
  const d = diffBlocks(["a", "b", "c"], ["a", "B", "c"]);
  expect(d.status).toEqual(["same", "changed", "same"]);
  expect(d.before).toEqual([null, "b", null]);
});

test("Block diff: a deleted block is removed and keeps its place", () => {
  const d = diffBlocks(["a", "b", "c"], ["a", "c"]);
  expect(d.status).toEqual(["same", "same"]);
  expect(d.removed).toEqual([{ at: 1, text: "b" }]);
});

test("Block diff: removed at the end", () => {
  const d = diffBlocks(["a", "b"], ["a"]);
  expect(d.removed).toEqual([{ at: 1, text: "b" }]);
});

test("Block diff: empty before makes everything added", () => {
  const d = diffBlocks([], ["a", "b"]);
  expect(d.status).toEqual(["added", "added"]);
  expect(d.removed).toEqual([]);
});

test("Block diff: empty after removes everything", () => {
  const d = diffBlocks(["a", "b"], []);
  expect(d.status).toEqual([]);
  expect(d.removed).toEqual([
    { at: 0, text: "a" },
    { at: 0, text: "b" },
  ]);
});

test("Block diff: two edits in one gap pair by position, the surplus is added", () => {
  const d = diffBlocks(["a", "x", "z"], ["a", "X", "Y", "q", "z"]);
  expect(d.status).toEqual(["same", "changed", "added", "added", "same"]);
});

test("Block diff: a moved block shows as removed and added", () => {
  const d = diffBlocks(["a", "b", "c"], ["b", "c", "a"]);
  expect(countDiff(d)).toEqual({ added: 1, changed: 0, removed: 1 });
});

test("Block diff: huge gap falls back to pairing by position", () => {
  const before = Array.from({ length: 4001 }, (_, i) => `b${i}`);
  const after = Array.from({ length: 4001 }, (_, i) => `a${i}`);
  const d = diffBlocks(before, after);
  expect(countDiff(d)).toEqual({ added: 0, changed: 4001, removed: 0 });
});
