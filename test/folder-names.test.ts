// @vitest-environment node
import { beforeEach, expect, test } from "vitest";
import { displayName, MAX_NAME, renameFolder } from "../src/ui/folder-names.js";

const data = new Map<string, string>();
beforeEach(() => {
  data.clear();
  (globalThis as unknown as { localStorage: unknown }).localStorage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
});

test("a name is kept per root id, trimmed and cut", () => {
  renameFolder("r1", "docs", "  Product line ");
  expect(displayName("r1", "docs")).toBe("Product line");
  expect(displayName("r2", "docs")).toBe("docs");
  renameFolder("r1", "docs", "x".repeat(MAX_NAME + 5));
  expect(displayName("r1", "docs")).toHaveLength(MAX_NAME);
});

test("an empty name or the folder's own name removes the display name", () => {
  for (const reset of ["", "   ", "docs"]) {
    renameFolder("r1", "docs", "Other");
    renameFolder("r1", "docs", reset);
    expect(displayName("r1", "docs")).toBe("docs");
    expect(data.size).toBe(0);
  }
});

test("without a root id the folder's own name is shown", () => {
  expect(displayName(undefined, "docs")).toBe("docs");
});

test("without local storage the name lasts for the page", () => {
  const broken = () => {
    throw new Error("denied");
  };
  (globalThis as unknown as { localStorage: unknown }).localStorage = {
    getItem: broken,
    setItem: broken,
    removeItem: broken,
  };
  renameFolder("r9", "docs", "Kept");
  expect(displayName("r9", "docs")).toBe("Kept");
  renameFolder("r9", "docs", "");
  expect(displayName("r9", "docs")).toBe("docs");
});
