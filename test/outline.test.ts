import { expect, test } from "vitest";
import { outlineOf, renderMarkdown } from "../src/core/render.js";

test("levels 1 to 4 with ids; deeper headings are left out", () => {
  const out = outlineOf("# A\n\n## B\n\n##### Deep\n\n## B\n");
  expect(out).toEqual([
    { level: 1, text: "A", id: "a" },
    { level: 2, text: "B", id: "b" },
    { level: 2, text: "B", id: "b-1" },
  ]);
});

test("every id is the id of a rendered heading", () => {
  const src = "# Same\n\n## Same\n\n### Same\n\n#### `code` title\n\ntext\n";
  const html = renderMarkdown(src);
  const out = outlineOf(src);
  expect(out).toHaveLength(4);
  for (const e of out) expect(html).toContain(`<h${e.level} id="${e.id}">`);
  expect(out[3]?.text).toBe("code title");
});

test("frontmatter and fenced code are skipped", () => {
  const src = "---\ntitle: x\n# not a heading\n---\n\n# Real\n\n```md\n# in a fence\n```\n";
  expect(outlineOf(src).map((e) => e.text)).toEqual(["Real"]);
});

test("a document without headings has an empty outline", () => {
  expect(outlineOf("just text\n\n- a list\n")).toEqual([]);
  expect(outlineOf("")).toEqual([]);
});
