import MarkdownIt from "markdown-it";
import { expect, test } from "vitest";
import { makeSlugger } from "../src/core/anchors.js";
import { parseDoc } from "../src/core/doc-index.js";
import { findDefs, hasId, scanInline } from "../src/core/id-refs.js";

const md = new MarkdownIt({ html: false });

function defsOf(src: string) {
  return findDefs(md.parse(src, {}), makeSlugger()).map((d) => [d.id, d.anchor, d.kind]);
}

function refsOf(src: string): string[] {
  const tokens = md.parse(src, {});
  const defs = findDefs(tokens, makeSlugger());
  const inl = new Set(defs.map((d) => d.inline));
  const out: string[] = [];
  tokens.forEach((t, i) => {
    if (t.type === "inline" && tokens[i - 1]?.type !== "heading_open")
      for (const h of scanInline(t.children, inl.has(i))) out.push(h.id);
  });
  return out;
}

test("headings and list items that begin with an ID define it", () => {
  expect(
    defsOf("### R-013 ID references\n\n- AD-11 Minimal ID references\n- **UC-02** Open a doc\n"),
  ).toEqual([
    ["R-013", "r-013-id-references", "heading"],
    ["AD-11", "id-ad-11", "item"],
    ["UC-02", "id-uc-02", "item"],
  ]);
});

test("a task-list item and a repeated list item define with distinct anchors", () => {
  expect(defsOf("- [ ] D-04 One\n- D-04 Two\n")).toEqual([
    ["D-04", "id-d-04", "item"],
    ["D-04", "id-d-04-1", "item"],
  ]);
});

test("heading anchors keep counting for headings that define nothing", () => {
  expect(defsOf("# Intro\n\n# Intro\n\n# R-1 Intro\n")).toEqual([["R-1", "r-1-intro", "heading"]]);
  expect(defsOf("# Intro\n\n# R-2\n\n# R-2\n")).toEqual([
    ["R-2", "r-2", "heading"],
    ["R-2", "r-2-1", "heading"],
  ]);
});

test("text that only mentions an ID defines nothing", () => {
  expect(defsOf("See R-013 in the text.\n\n- see AD-11\n")).toEqual([]);
});

test("references: code, fences, link text, lookalikes and the definition itself are not references", () => {
  const src = [
    "# R-013 Title",
    "",
    "Text R-013, AD-11 and (UC-02).",
    "",
    "`R-014` and PAD-15 and R- and see-R-5 and R-16x and D-7_",
    "",
    "```",
    "AD-99",
    "```",
    "",
    "[R-17 here](x.md)",
    "",
    "- D-04 defined here and mentions R-20",
  ].join("\n");
  expect(refsOf(src)).toEqual(["R-013", "AD-11", "UC-02", "R-20"]);
});

test("hasId is a cheap pre-check", () => {
  expect(hasId("nothing here")).toBe(false);
  expect(hasId("see AD-3")).toBe(true);
  expect(hasId("PAD-3")).toBe(false);
});

test("parseDoc reports defs and references and ignores frontmatter", () => {
  const info = parseDoc(
    "a.md",
    "---\ntitle: x\n---\n# Doc\n\n## AD-11 Minimal\n\nSee R-013 and AD-11.\n",
  );
  expect(info.defs).toEqual([{ id: "AD-11", anchor: "ad-11-minimal" }]);
  expect(info.ids.sort()).toEqual(["AD-11", "R-013"]);
  expect(info.headings.map((h) => h.text)).toEqual(["Doc", "AD-11 Minimal"]);
});
