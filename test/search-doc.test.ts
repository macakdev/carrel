import { expect, test } from "vitest";
import { makeSlugger } from "../src/core/anchors.js";
import { extractSearchDoc } from "../src/core/search-doc.js";

const SRC = [
  "---",
  "tags: hidden",
  "---",
  "Intro words.",
  "",
  "# Guide",
  "",
  "Alpha text.",
  "",
  "## Setup",
  "",
  "```js",
  "secretcode()",
  "```",
  "",
  "First setup.",
  "",
  "## Setup",
  "",
  "Second setup.",
  "",
].join("\n");

test("sections, title and text before the first heading", () => {
  const d = extractSearchDoc("a/guide.md", SRC);
  expect(d.title).toBe("Guide");
  expect(d.sections[0]).toEqual({ heading: "", anchor: "", text: "Intro words." });
  expect(d.sections.map((s) => s.heading)).toEqual(["", "Guide", "Setup", "Setup"]);
});

test("anchors equal the slugger's for repeated headings", () => {
  const d = extractSearchDoc("a.md", SRC);
  const s = makeSlugger();
  const expected = ["Guide", "Setup", "Setup"].map((h) => s(h));
  expect(d.sections.slice(1).map((x) => x.anchor)).toEqual(expected);
  expect(expected[2]).toBe("setup-1");
});

test("code fences and frontmatter are skipped", () => {
  const d = extractSearchDoc("a.md", SRC);
  const all = d.sections.map((x) => x.text).join(" ");
  expect(all).not.toContain("secretcode");
  expect(all).not.toContain("hidden");
  expect(all).toContain("First setup.");
});

test("title falls back to the file name", () => {
  expect(extractSearchDoc("x/notes.md", "no heading").title).toBe("notes");
});
