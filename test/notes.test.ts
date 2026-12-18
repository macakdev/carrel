// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { buildPrompt, loadNotes, nearestHeadingId, refOf, saveNotes } from "../src/ui/notes.js";

class Store {
  d = new Map<string, string>();
  getItem(k: string) {
    return this.d.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.d.set(k, v);
  }
  removeItem(k: string) {
    this.d.delete(k);
  }
}

beforeEach(() => {
  (globalThis as unknown as { sessionStorage: Store }).sessionStorage = new Store();
});

describe("notes", () => {
  it("builds the prompt with and without a heading and a multi-line quote", () => {
    const p = buildPrompt(
      [
        { path: "a/one.md", heading: "intro", quote: "line 1\nline 2", text: "fix this" },
        { path: "b.md", heading: null, quote: "q", text: "and this" },
      ],
      "docs",
    );
    expect(p).toBe(
      "Notes on the documents in docs:\n\n## 1. a/one.md#intro\n> line 1\n> line 2\n\nfix this\n\n## 2. b.md\n> q\n\nand this\n",
    );
    expect(refOf({ path: "x.md", heading: null })).toBe("x.md");
  });

  it("round-trips per folder and clears", () => {
    const n = { path: "a.md", heading: null, quote: "q", text: "t" };
    saveNotes("f1", [n]);
    expect(loadNotes("f1")).toEqual([n]);
    expect(loadNotes("f2")).toEqual([]);
    saveNotes("f1", []);
    expect(loadNotes("f1")).toEqual([]);
  });

  it("takes the nearest heading before the selection", () => {
    expect(
      nearestHeadingId([
        { id: "a", before: true },
        { id: "b", before: true },
        { id: "c", before: false },
      ]),
    ).toBe("b");
    expect(nearestHeadingId([{ id: "c", before: false }])).toBeNull();
  });
});
