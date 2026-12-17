import { expect, test } from "vitest";
import { resolveLink } from "../src/core/links.js";

test("relative link with anchor", () => {
  expect(resolveLink("docs/a.md", "../b/c.md#sec")).toEqual({
    kind: "internal",
    target: "b/c.md",
    anchor: "sec",
  });
});

test("same-document anchor", () => {
  expect(resolveLink("docs/a.md", "#intro")).toEqual({
    kind: "internal",
    target: "docs/a.md",
    anchor: "intro",
  });
});

test("external and outside", () => {
  expect(resolveLink("a.md", "https://example.com/x")).toEqual({ kind: "external" });
  expect(resolveLink("a.md", "//example.com/x")).toEqual({ kind: "external" });
  expect(resolveLink("a.md", "../../etc/passwd")).toEqual({ kind: "outside" });
  expect(resolveLink("a.md", "/etc/passwd")).toEqual({ kind: "outside" });
  expect(resolveLink("a.md", "")).toEqual({ kind: "outside" });
  expect(resolveLink("a.md", "a\\b.md")).toEqual({ kind: "outside" });
});

test("percent-encoded names", () => {
  expect(resolveLink("a.md", "my%20doc.md#x")).toEqual({
    kind: "internal",
    target: "my doc.md",
    anchor: "x",
  });
});

test("mailto is external", () => {
  expect(resolveLink("a.md", "mailto:x@y.z")).toEqual({ kind: "external" });
});
