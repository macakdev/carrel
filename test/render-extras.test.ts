import { describe, expect, test } from "vitest";
import { renderMarkdown } from "../src/core/render.js";

describe("alerts", () => {
  for (const kind of ["NOTE", "TIP", "IMPORTANT", "WARNING", "CAUTION"]) {
    test(`${kind} is a card with its label`, () => {
      const html = renderMarkdown(`> [!${kind}]\n> body\n`);
      expect(html).toContain(`markdown-alert-${kind.toLowerCase()}`);
      expect(html).toContain(`>${kind[0]}${kind.slice(1).toLowerCase()}</span>`);
      expect(html).toContain("body");
    });
  }
  test("the marker is case-insensitive", () => {
    expect(renderMarkdown("> [!note]\n> x\n")).toContain("markdown-alert-note");
  });
  test("a plain blockquote stays a blockquote", () => {
    const html = renderMarkdown("> just a quote\n");
    expect(html).toContain("<blockquote>");
    expect(html).not.toContain("markdown-alert");
  });
  test("an unknown kind stays a blockquote", () => {
    expect(renderMarkdown("> [!DANGER]\n> x\n")).toContain("<blockquote>");
  });
  test("a marker alone on the line leaves no empty paragraph", () => {
    const html = renderMarkdown("> [!TIP]\n>\n> second paragraph\n");
    expect(html).not.toContain("<p></p>");
    expect(html).toContain("<p>second paragraph</p>");
  });
  test("nested content and a following blockquote work", () => {
    const html = renderMarkdown("> [!NOTE]\n> - a\n> - b\n>\n> > inner\n\n> after\n");
    expect(html).toContain("<li>a</li>");
    expect(html).toContain("<blockquote>\n<p>inner</p>");
    expect(html.match(/markdown-alert-note/g)).toHaveLength(1);
    expect(html).toContain("<p>after</p>");
  });
});

describe("mark", () => {
  test("==x== is highlighted, with inline markup inside", () => {
    expect(renderMarkdown("a ==b **c**== d")).toContain("<mark>b <strong>c</strong></mark>");
  });
  test("spaces inside the delimiters do not mark", () => {
    const html = renderMarkdown("a == b == c");
    expect(html).not.toContain("<mark>");
  });
  test("an unclosed delimiter stays text", () => {
    expect(renderMarkdown("a ==b")).toContain("a ==b");
  });
  test("code is untouched", () => {
    expect(renderMarkdown("`==x==`")).toContain("<code>==x==</code>");
  });
});

describe("math", () => {
  test("inline and display inline", () => {
    expect(renderMarkdown("$x^2$")).toContain('<span class="math math-inline">x^2</span>');
    expect(renderMarkdown("a $$x$$ b")).toContain('<span class="math math-display">x</span>');
  });
  test("block, multi-line and one-line", () => {
    expect(renderMarkdown("$$\na\nb\n$$\n")).toContain('<div class="math math-display">a\nb</div>');
    expect(renderMarkdown("$$ a+b $$\n")).toContain('<div class="math math-display">a+b</div>');
  });
  test("money stays text", () => {
    const html = renderMarkdown("It costs $5 and $10 today.");
    expect(html).not.toContain("math");
    expect(html).toContain("$5 and $10");
  });
  test("an escaped dollar stays text", () => {
    const html = renderMarkdown("\\$a\\$ and $b$");
    expect(html).toContain("$a$");
    expect(html.match(/class="math/g)).toHaveLength(1);
  });
  test("code is untouched", () => {
    const html = renderMarkdown("`$x$`\n\n```\n$$\nx\n$$\n```\n");
    expect(html).not.toContain("math");
  });
  test("markup in math source is escaped", () => {
    const html = renderMarkdown("$<script>alert(1)</script>$");
    expect(html).not.toContain("<script");
  });
});
