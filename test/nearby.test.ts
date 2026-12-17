import { expect, test } from "vitest";
import { nearbyDocs } from "../src/ui/nearby.js";

const tree = ["docs/a.md", "docs/b.md", "docs/deep/c.md", "other/d.md", "README.md"];

test("lists the documents of the same folder, without the deleted one", () => {
  expect(nearbyDocs("docs/a.md", tree)).toEqual(["docs/b.md"]);
});

test("falls back to the nearest parent folder that holds documents", () => {
  expect(nearbyDocs("docs/deep/gone/x.md", tree)).toEqual(["docs/deep/c.md"]);
  expect(nearbyDocs("docs/deep/c.md", tree)).toEqual(["docs/a.md", "docs/b.md"]);
  expect(nearbyDocs("docs/gone/x.md", tree)).toEqual(["docs/a.md", "docs/b.md"]);
  expect(nearbyDocs("nowhere/x.md", tree)).toEqual(["README.md"]);
});

test("lists at most five, in tree order", () => {
  const many = Array.from({ length: 9 }, (_, i) => `d/${i}.md`);
  expect(nearbyDocs("d/gone.md", many)).toEqual(many.slice(0, 5));
});

test("nothing nearby when the folder is empty", () => {
  expect(nearbyDocs("only.md", [])).toEqual([]);
});
