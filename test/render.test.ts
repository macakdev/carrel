import { expect, test } from "vitest";
import { renderMarkdown } from "../src/core/render.js";

test("renders a heading", () => {
  expect(renderMarkdown("# Title")).toContain('<h1 id="title">Title</h1>');
});

test("renders a table", () => {
  const html = renderMarkdown("| a | b |\n| - | - |\n| 1 | 2 |\n");
  expect(html).toContain("<table>");
  expect(html).toContain("<thead>");
  expect(html).toMatch(/<tbody>\s*<tr>\s*<td>1<\/td>/);
});

test("renders task lists as disabled checkboxes", () => {
  const html = renderMarkdown("- [ ] open\n- [x] done\n");
  expect(html.match(/<input[^>]*disabled/g)).toHaveLength(2);
  expect(html.match(/checked/g)).toHaveLength(1);
  expect(html).toMatch(/<input[^>]*checked[^>]*> done/);
  expect(html).toContain("open");
  expect(html).not.toContain("[ ]");
});

test("heading slug", () => {
  expect(renderMarkdown("## Hello, World!")).toContain('id="hello-world"');
});

test("repeated headings get a counter", () => {
  const html = renderMarkdown("## Notes\n\n## Notes\n");
  expect(html).toContain('id="notes"');
  expect(html).toContain('id="notes-1"');
});

test("frontmatter becomes chips and a closed all-properties table", () => {
  const html = renderMarkdown("---\ntitle: A\nstatus: draft\ntags: [x, y]\n---\n# Body");
  expect(html).toContain('<span class="fm-chip">title: A</span>');
  expect(html).toContain('<span class="fm-chip fm-chip-status">draft</span>');
  expect(html).toContain('<span class="fm-chip">x</span>');
  expect(html).toContain('<details class="frontmatter"><summary>all properties</summary>');
  expect(html).toContain("<th>tags</th><td>x, y</td>");
  expect(html).not.toContain("open");
  expect(html).not.toContain("<hr");
});

test("frontmatter chips come after the first heading", () => {
  const html = renderMarkdown("---\ntitle: A\n---\n# Body\n\ntext");
  expect(html.startsWith("<h1")).toBe(true);
  expect(html.indexOf("fm-chips")).toBeGreaterThan(html.indexOf("</h1>"));
  expect(html.indexOf("fm-chips")).toBeLessThan(html.indexOf("<p>text"));
});

test("frontmatter without a heading comes first, nested values only in the table", () => {
  const html = renderMarkdown("---\nmeta:\n  a: 1\nn: 2\n---\ntext");
  expect(html.startsWith('<div class="fm-chips">')).toBe(true);
  expect(html).toContain('<span class="fm-chip">n: 2</span>');
  expect(html).not.toContain("meta:");
  expect(html).toContain('<th>meta</th><td>{"a":1}</td>');
});

test("at most eight chips", () => {
  const keys = Array.from({ length: 12 }, (_, i) => `k${i}: v`).join("\n");
  const html = renderMarkdown(`---\n${keys}\n---\n# T`);
  expect(html.match(/class="fm-chip"/g)).toHaveLength(8);
  expect(html).toContain("<th>k11</th>");
});

test("invalid YAML falls back to the raw text", () => {
  const html = renderMarkdown("---\na: [1\nb: : :\n---\n# T");
  expect(html).toContain("<summary>Frontmatter</summary><pre>a: [1");
  expect(html).not.toContain("fm-chips");
});

test("frontmatter text is escaped", () => {
  const html = renderMarkdown("---\nx: <script>1</script>\n---\nbody");
  expect(html).toContain("&lt;script&gt;");
  expect(html).not.toContain("<script");
});

test("footnotes link both ways", () => {
  const html = renderMarkdown("Text[^1]\n\n[^1]: The note.\n");
  expect(html).toContain('<sup class="footnote-ref" id="fnref1"><a href="#fn1">[1]</a></sup>');
  expect(html).toContain('<li id="fn1" class="footnote-item">');
  expect(html).toContain('<a href="#fnref1" class="footnote-backref">');
  expect(html).toContain('<section class="footnotes">');
});

test("mark, emoji and plain shortcuts", () => {
  const html = renderMarkdown("==hot== :tada: :)");
  expect(html).toContain("<mark>hot</mark>");
  expect(html).toContain("\u{1F389}");
  expect(html).toContain(":)");
});

test("alerts render as labelled cards", () => {
  const html = renderMarkdown("> [!WARNING]\n> Careful **now**\n");
  expect(html).toContain('class="markdown-alert markdown-alert-warning"');
  expect(html).toContain('<span class="markdown-alert-title">Warning</span>');
  expect(html).toContain("<strong>now</strong>");
  expect(html).not.toContain("[!WARNING]");
});

test("math is source-only markup", () => {
  const html = renderMarkdown("Inline $a<b$ and\n\n$$\nx^2\n$$\n");
  expect(html).toContain('<span class="math math-inline">a&lt;b</span>');
  expect(html).toContain('<div class="math math-display">x^2</div>');
});

test("the sanitizer drops classes and ids it does not know", () => {
  const html = renderMarkdown(
    '<div class="evil markdown-alert" id="x" onclick="a()">t</div><sup id="s" class="x">1</sup>',
  );
  expect(html).toContain('<div class="markdown-alert">');
  expect(html).not.toContain("evil");
  expect(html).not.toContain('id="x"');
  expect(html).toContain('<sup id="s">1</sup>');
});

test("unclosed frontmatter is not frontmatter", () => {
  const html = renderMarkdown("---\ntitle: A\n\nbody");
  expect(html).not.toContain("frontmatter");
  expect(html).toContain("<hr");
});

test("removes script elements and handlers, keeps text", () => {
  const html = renderMarkdown('<script>alert(1)</script>\n\n<p onclick="x()">hi</p>');
  expect(html).not.toContain("script");
  expect(html).not.toContain("alert");
  expect(html).not.toContain("onclick");
  expect(html).toContain("hi");
});

test("removes javascript links", () => {
  expect(renderMarkdown("[x](javascript:alert(1))")).not.toContain("href");
  expect(renderMarkdown('<a href="javascript:alert(1)">x</a>')).not.toContain("javascript:");
});

test("removes style attributes, iframes and non-checkbox inputs", () => {
  const html = renderMarkdown(
    '<p style="color:red">a</p>\n\n<iframe src="https://x.test"></iframe>\n\n<input type="text" name="n">\n',
  );
  expect(html).not.toContain("style");
  expect(html).not.toContain("iframe");
  expect(html).not.toContain("<input");
});

test("img handlers are removed", () => {
  const html = renderMarkdown('<img src="p.png" onerror="x()">');
  expect(html).not.toContain("onerror");
  expect(html).toContain("/api/asset?path=p.png");
});

test("relative image is rewritten against the document folder", () => {
  expect(renderMarkdown("![x](img/p.svg)", "docs/a.md")).toContain(
    'src="/api/asset?path=docs%2Fimg%2Fp.svg"',
  );
  expect(renderMarkdown("![x](img/p.svg)")).toContain('src="/api/asset?path=img%2Fp.svg"');
  expect(renderMarkdown("![x](../p.svg)", "docs/a.md")).toContain("/api/asset?path=p.svg");
});

test("image leaving the folder loses its src", () => {
  const html = renderMarkdown("![x](../../p.svg)", "docs/a.md");
  expect(html).toContain("<img");
  expect(html).not.toContain("src=");
});

test("remote and protocol-relative images lose their src", () => {
  for (const u of [
    "https://example.com/p.png",
    "//example.com/p.png",
    "data:image/png;base64,AA",
  ]) {
    const html = renderMarkdown(`![x](${u})`);
    expect(html).toContain("<img");
    expect(html).not.toContain("src=");
  }
});

test("internal link is rewritten with and without anchor", () => {
  const html = renderMarkdown("[a](b.md#second) [c](docs/d%20e.md)", "x.md");
  expect(html).toContain('href="/b.md#second"');
  expect(html).toContain('href="/docs/d%20e.md"');
});

test("link to a missing target is an inert broken span", () => {
  const html = renderMarkdown("[gone](missing.md)", "a.md", { exists: () => false });
  expect(html).toMatch(/<span class="broken-link" title="Broken link: missing\.md">/);
  expect(html).toContain("gone");
  expect(html).toContain("\u26a0");
  expect(html).toContain("(broken link)");
  expect(html).not.toContain("<a");
  expect(html).not.toContain("href");
});

test("nested emphasis inside a broken link stays balanced", () => {
  const html = renderMarkdown("[**bold** x](missing.md)", "a.md", { exists: () => false });
  expect(html).toContain("<strong>bold</strong>");
  expect(html.match(/<span/g)).toHaveLength(2);
  expect(html.match(/<\/span>/g)).toHaveLength(2);
});

test("a link outside the root is broken", () => {
  const html = renderMarkdown("[e](../../x.md)", "a.md");
  expect(html).toContain("broken-link");
});

test("external links open in a new tab", () => {
  const html = renderMarkdown("[site](https://example.com/p)");
  expect(html).toContain('target="_blank"');
  expect(html).toContain('rel="noopener noreferrer"');
});

test("author-written target is removed from internal links", () => {
  const html = renderMarkdown('<a href="b.md" target="_blank" rel="x">x</a>');
  expect(html).not.toContain("target");
  expect(html).not.toContain("rel=");
});

test("javascript links stay removed", () => {
  const html = renderMarkdown('[x](javascript:alert(1)) <a href="javascript:alert(1)">y</a>');
  expect(html).not.toMatch(/href="javascript:/i);
  expect(html).not.toContain("<a href");
});

test("mailto links stay plain", () => {
  const html = renderMarkdown("[m](mailto:a@b.c)");
  expect(html).toContain('href="mailto:a@b.c"');
  expect(html).not.toContain("target");
});

const defs: Record<string, { path: string; anchor: string }[]> = {
  "R-013": [{ path: "req/r.md", anchor: "r-013-id-references" }],
  "D-04": [{ path: "b.md", anchor: "id-d-04" }],
  "AD-10": [{ path: "b.md", anchor: "id-ad-10" }],
  "IN-33": [{ path: "inbox.md", anchor: "id-in-33" }],
  "R-001": [
    { path: "x.md", anchor: "r-001" },
    { path: "y.md", anchor: "r-001" },
  ],
};
const known = new Set(["R", "D", "AD", "IN"]);
const ids = (id: string) => (known.has(id.slice(0, id.indexOf("-"))) ? (defs[id] ?? []) : null);

test("an ID with one definition links to it", () => {
  const html = renderMarkdown("See R-013 and D-04.", "a.md", { ids });
  expect(html).toContain('<a href="/req/r.md#r-013-id-references">R-013</a>');
  expect(html).toContain('<a href="/b.md#id-d-04">D-04</a>');
});

test("an unresolved ID is marked like a broken link", () => {
  const html = renderMarkdown("Is R-999 known?", "a.md", { ids });
  expect(html).toContain('<span class="broken-link" title="Unresolved ID: R-999">');
  expect(html).toContain("R-999");
  expect(html).toContain("(unresolved ID)");
  expect(html).not.toMatch(/<a [^>]*>R-999/);
});

test("an ambiguous ID names its candidates", () => {
  const html = renderMarkdown("Both R-001.", "z.md", { ids });
  expect(html).toContain(
    '<span class="id-ambiguous" title="Defined in several places: x.md#r-001, y.md#r-001">',
  );
  expect(html).toContain('<a href="/x.md#r-001">x.md</a>');
  expect(html).toContain('<a href="/y.md#r-001">y.md</a>');
});

test("IDs in code, headings, link text and their own definition stay as they are", () => {
  const html = renderMarkdown(
    "# Plan for R-013\n\n`R-013` and [R-013](x.md)\n\n- D-04 defined here\n- [ ] AD-10 task\n",
    "b.md",
    { ids },
  );
  expect(html).toContain('<h1 id="plan-for-r-013">Plan for R-013</h1>');
  expect(html).toContain("<code>R-013</code>");
  expect(html).toContain('<li id="id-d-04">D-04 defined here</li>');
  expect(html).toContain('<li id="id-ad-10"><input type="checkbox" disabled /> AD-10 task</li>');
  expect(html.match(/R-013/g)?.length).toBe(3);
  expect(html).not.toContain("req/r.md");
});

test("a table row that defines an ID gets its anchor; an unknown prefix stays text", () => {
  const html = renderMarkdown(
    "| ID | x |\n| - | - |\n| IN-33 | row |\n\nSHA-256 and IN-33.\n",
    "inbox.md",
    {
      ids,
    },
  );
  expect(html).toContain('<tr id="id-in-33">');
  expect(html).toContain('<a href="/inbox.md#id-in-33">IN-33</a>');
  expect(html).toContain("SHA-256");
  expect(html).not.toMatch(/broken-link[^>]*>[^<]*SHA/);
  // another document does not get the id
  expect(renderMarkdown("| ID |\n| - |\n| IN-33 |\n", "other.md", { ids })).not.toContain("<tr id");
});

test("without a resolver IDs stay plain text", () => {
  const html = renderMarkdown("See R-013.\n\n- D-04 item\n");
  expect(html).toContain("<p>See R-013.</p>");
  expect(html).toContain("<li>D-04 item</li>");
});

test("a bold or table-cell ID is rewritten and markup around it is kept", () => {
  const html = renderMarkdown("**R-013** and\n\n| a |\n| - |\n| see R-013 |\n", "a.md", { ids });
  expect(html).toContain('<strong><a href="/req/r.md#r-013-id-references">R-013</a></strong>');
  expect(html).toMatch(/<td>see <a href="\/req\/r\.md#r-013-id-references">R-013<\/a><\/td>/);
});

test("a bare http(s) URL in text becomes an external link that opens in a new tab", () => {
  const html = renderMarkdown('Board: https://example.com/board/abc123 ("shared").');
  expect(html).toContain(
    '<a href="https://example.com/board/abc123" target="_blank" rel="noopener noreferrer">https://example.com/board/abc123</a>',
  );
});

test("text that only looks like an address stays text; a javascript: URL is never linked", () => {
  const html = renderMarkdown(
    "See example.com, mail me@example.com or javascript:alert(1) and ftp://host/x.",
  );
  expect(html).not.toContain("<a ");
});

test("a URL inside code stays code", () => {
  const html = renderMarkdown("`https://example.com` and\n\n```\nhttps://example.com\n```\n");
  expect(html).not.toContain("<a ");
});

test("with a folder, links, ID links and images carry it", () => {
  const html = renderMarkdown("[a](b.md#x) ![i](p.png)", "docs/a.md", { folder: "my folder" });
  expect(html).toContain('href="/my%20folder/docs/b.md#x"');
  expect(html).toContain('src="/api/my%20folder/asset?path=docs%2Fp.png"');
});
