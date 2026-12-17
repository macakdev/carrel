import { expect, test } from "vitest";
import { contextOf } from "../src/core/backlinks.js";

const none = new Set<string>();

test("a link gives the text around it and the link text as the reference", () => {
  const c = contextOf("# A\n\nSee [the B doc](b.md) for the details.\n", "a.md", "b.md", none);
  expect(c).toEqual({ before: "See ", text: "the B doc", after: " for the details." });
});

test("a link with an anchor, and a link from a subfolder, resolve to the target", () => {
  expect(contextOf("Go [there](b.md#top).", "a.md", "b.md", none)?.text).toBe("there");
  expect(contextOf("Go [there](../b.md).", "sub/a.md", "b.md", none)?.text).toBe("there");
});

test("an ID the target defines counts, an ID it does not define does not", () => {
  const src = "Needed for R-007 and AD-11.\n";
  expect(contextOf(src, "plan.md", "req.md", new Set(["R-007"]))).toEqual({
    before: "Needed for ",
    text: "R-007",
    after: " and AD-11.",
  });
  expect(contextOf(src, "plan.md", "req.md", new Set(["R-099"]))).toBeNull();
});

test("the first reference in document order wins", () => {
  const src = "First [x](c.md).\n\nThen [y](b.md) and later [z](b.md).\n";
  expect(contextOf(src, "a.md", "b.md", none)?.text).toBe("y");
});

test("no reference, a self link and an external link give null", () => {
  expect(contextOf("Plain text.", "a.md", "b.md", none)).toBeNull();
  expect(contextOf("[me](a.md)", "a.md", "a.md", none)).toBeNull();
  expect(contextOf("[web](https://example.com/b.md)", "a.md", "b.md", none)).toBeNull();
});

test("a long sentence is cut with an ellipsis on the cut side", () => {
  const filler = "word ".repeat(40);
  const c = contextOf(`${filler}[b](b.md) ${filler}`, "a.md", "b.md", none);
  expect(c?.before.startsWith("…")).toBe(true);
  expect(c?.after.endsWith("…")).toBe(true);
  expect((c?.before.length ?? 0) <= 62).toBe(true);
});

test("markup in the text stays text", () => {
  const c = contextOf("Look <img src=x onerror=alert(1)> at [b](b.md) now.", "a.md", "b.md", none);
  expect(c?.before).toContain("<img src=x onerror=alert(1)>");
});

test("a heading counts for links but not for IDs, and frontmatter is skipped", () => {
  expect(contextOf("# See [b](b.md)\n", "a.md", "b.md", none)?.text).toBe("b");
  expect(contextOf("# About R-007\n", "a.md", "r.md", new Set(["R-007"]))).toBeNull();
  expect(
    contextOf("---\nlink: [b](b.md)\n---\nBody [b](b.md).\n", "a.md", "b.md", none)?.before,
  ).toBe("Body ");
});
