import { expect, test } from "vitest";
import { wordCount } from "../src/core/doc-meta.js";

test("counts words in the body", () => {
  expect(wordCount("# Title\n\nOne two  three\nfour")).toBe(5);
});

test("skips frontmatter and punctuation-only tokens", () => {
  expect(wordCount("---\ntitle: x y z\n---\nhello --- world | ")).toBe(2);
});

test("empty source is zero", () => {
  expect(wordCount("")).toBe(0);
});
