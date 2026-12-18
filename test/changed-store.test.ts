import { expect, test } from "vitest";
import { changedPaths } from "../src/ui/changed.js";
import { createChangedStore, memoryBackend } from "../src/ui/changed-store.js";

const rec = (mtime: number, blocks = ["a"]) => ({ mtime, at: 1, blocks });

test("Two roots, separate histories", async () => {
  const store = createChangedStore(memoryBackend());
  await store.write("root-one", "a.md", rec(10, ["one"]));
  await store.write("root-two", "a.md", rec(20, ["two"]));
  expect([...(await store.seen("root-one")).keys()]).toEqual(["a.md"]);
  expect((await store.read("root-one", "a.md"))?.blocks).toEqual(["one"]);
  expect((await store.read("root-two", "a.md"))?.blocks).toEqual(["two"]);
  expect(await store.read("root-three", "a.md")).toBeUndefined();
  expect((await store.seen("root-three")).size).toBe(0);
});

test("Stored on open", async () => {
  const store = createChangedStore(memoryBackend());
  let calls = 0;
  store.subscribe(() => calls++);
  await store.write("r", "x.md", rec(5, ["p", "q"]));
  expect(await store.read("r", "x.md")).toEqual({ mtime: 5, at: 1, blocks: ["p", "q"] });
  expect(calls).toBe(1);
  await store.write("r", "x.md", rec(6, ["p"]));
  expect((await store.read("r", "x.md"))?.mtime).toBe(6);
});

test("a failing backend degrades to nothing", async () => {
  const bad = {
    getMeta: () => Promise.reject(new Error("x")),
    getText: () => Promise.reject(new Error("x")),
    put: () => Promise.reject(new Error("x")),
    listMeta: () => Promise.reject(new Error("x")),
  };
  const store = createChangedStore(bad);
  await store.write("r", "a.md", rec(1));
  expect(await store.read("r", "a.md")).toBeUndefined();
  expect((await store.seen("r")).size).toBe(0);
});

test("marking rule: never opened and an empty store mark nothing", () => {
  expect(changedPaths(["a.md", "b.md"], [100, 100], new Map()).size).toBe(0);
  const seen = new Map([["a.md", { mtime: 50, at: 1 }]]);
  expect([...changedPaths(["a.md", "b.md"], [100, 100], seen)]).toEqual(["a.md"]);
});

test("marking rule: an equal or older time is not a change, 0 never marks", () => {
  const seen = new Map([
    ["a.md", { mtime: 100, at: 1 }],
    ["b.md", { mtime: 100, at: 1 }],
    ["c.md", { mtime: 100, at: 1 }],
  ]);
  expect(changedPaths(["a.md", "b.md", "c.md"], [100, 90, 0], seen).size).toBe(0);
});

test("opened keeps the read text and its time, only the mark follows", async () => {
  const store = createChangedStore(memoryBackend());
  await store.opened("r", "a.md", 9); // nothing stored: no-op
  expect(await store.read("r", "a.md")).toBeUndefined();
  await store.write("r", "a.md", { mtime: 5, at: 7, blocks: ["old"] });
  await store.opened("r", "a.md", 9);
  expect(await store.read("r", "a.md")).toEqual({ mtime: 9, at: 7, blocks: ["old"] });
  expect(changedPaths(["a.md"], [9], await store.seen("r")).size).toBe(0);
});
