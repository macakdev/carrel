import { expect, test } from "vitest";
import { firstDoc } from "../src/core/first-doc.js";

test("README.md wins over index.md", () => {
  expect(firstDoc(["a/x.md", "index.md", "README.md"])).toBe("README.md");
});

test("index.md wins over other files", () => {
  expect(firstDoc(["a/x.md", "index.md", "z.md"])).toBe("index.md");
});

test("match is case-insensitive", () => {
  expect(firstDoc(["a.md", "Readme.MD"])).toBe("Readme.MD");
});

test("a nested README is not special", () => {
  expect(firstDoc(["docs/README.md", "z.md"])).toBe("docs/README.md");
  expect(firstDoc(["a/x.md", "docs/README.md", "z.md"])).toBe("a/x.md");
});

test("no documents gives undefined", () => {
  expect(firstDoc([])).toBeUndefined();
});
