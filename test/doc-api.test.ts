import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { createApp } from "../src/server/app.js";
import { idOf } from "./folder-id.js";

function folder(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "carrel-doc-"));
  for (const [f, body] of Object.entries(files)) {
    const p = join(root, f);
    mkdirSync(join(p, ".."), { recursive: true });
    writeFileSync(p, body);
  }
  return root;
}

function api(root: string, query = "") {
  const app = createApp({ root, uiDir: root });
  return app.request(`/api/${idOf(root)}/doc${query}`, { headers: { host: "127.0.0.1" } });
}

const root = folder({
  "README.md": "# Hello",
  "a/b.md": "b text",
  "data.json": "{}",
  ".hidden/a.md": "h",
});

test("no path returns the first document", async () => {
  const res = await api(root);
  expect(res.status).toBe(200);
  const body = (await res.json()) as { path: string; html: string };
  expect(body.path).toBe("README.md");
  expect(body.html).toContain(">Hello</h1>");
});

test("without README or index the first in tree order", async () => {
  const body = (await (await api(folder({ "z.md": "z", "a/b.md": "b" }))).json()) as {
    path: string;
  };
  expect(body.path).toBe("a/b.md");
});

test("explicit path", async () => {
  const res = await api(root, "?path=README.md");
  expect(res.status).toBe(200);
  expect(((await res.json()) as { html: string }).html).toContain(">Hello</h1>");
});

test("rejects traversal, absolute, non-Markdown and dot directories", async () => {
  for (const p of ["../x.md", "/etc/passwd.md", "data.json", ".hidden/a.md", "a%00.md"]) {
    expect((await api(root, `?path=${p}`)).status, p).toBe(400);
  }
});

test("missing file is 404", async () => {
  expect((await api(root, "?path=nope.md")).status).toBe(404);
});

test("folder without Markdown is 404", async () => {
  expect((await api(folder({ "a.txt": "x" }))).status).toBe(404);
});

test("a document with an image returns the rewritten src", async () => {
  const r = folder({ "docs/a.md": "![x](img/p.svg)" });
  const body = (await (await api(r, "?path=docs/a.md")).json()) as { html: string };
  expect(body.html).toContain(`src="/api/${idOf(r)}/asset?path=docs%2Fimg%2Fp.svg"`);
});

test("links to existing documents are rewritten, others are broken", async () => {
  const dir = folder({
    "README.md":
      "[ok](a/b.md#x) [gone](gone.md) [h](.hidden/a.md) [p](pic.png) [up](a/../a/b.md) [esc](out.md)",
    "a/b.md": "# x",
    "pic.png": "png",
    ".hidden/a.md": "h",
  });
  const outside = mkdtempSync(join(tmpdir(), "carrel-out-"));
  writeFileSync(join(outside, "o.md"), "o");
  symlinkSync(join(outside, "o.md"), join(dir, "out.md"));
  const before = snapshot(dir);
  const body = (await (await api(dir, "?path=README.md")).json()) as { html: string };
  expect(body.html).toContain(`href="/${idOf(dir)}/a/b.md#x"`);
  expect(body.html.match(new RegExp(`href="/${idOf(dir)}/a/b\\.md"`, "g"))).toHaveLength(1);
  expect(body.html.match(/class="broken-link"/g)).toHaveLength(4);
  expect(body.html).not.toContain('href="/gone.md');
  expect(snapshot(dir)).toEqual(before);
});

test("a link with ../ from a subfolder resolves", async () => {
  const dir = folder({ "a/b.md": "[r](../README.md)", "README.md": "# r" });
  const body = (await (await api(dir, "?path=a/b.md")).json()) as { html: string };
  expect(body.html).toContain(`href="/${idOf(dir)}/README.md"`);
});

function snapshot(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out.push(`${p}:${lstatSync(p).mtimeMs}:${lstatSync(p).size}`);
    }
  };
  walk(dir);
  return out.sort();
}

test("the outline lists h1-h4 headings and is empty without headings", async () => {
  const r = folder({ "a.md": "# One\n\n## Two\n\n##### Skip\n", "b.md": "no headings\n" });
  const a = (await (await api(r, "?path=a.md")).json()) as { outline: unknown };
  expect(a.outline).toEqual([
    { level: 1, text: "One", id: "one" },
    { level: 2, text: "Two", id: "two" },
  ]);
  const b = (await (await api(r, "?path=b.md")).json()) as { outline: unknown };
  expect(b.outline).toEqual([]);
});

test("IDs resolve across documents; documents without an ID need no index", async () => {
  const r = folder({
    "a.md": "# A\n\nSee AD-11 and R-404.\n",
    "arch/d.md": "# Decisions\n\n### AD-11 Minimal\n\n### AD-12 Two\n\n### AD-13 Three\n",
    ".hidden/h.md": "### R-404 Hidden\n",
    "r.md": "### R-001 a\n\n### R-002 b\n\n### R-003 c\n",
    "plain.md": "# Plain\n",
  });
  const before = readdirSync(r, { recursive: true }).sort();
  const a = (await (await api(r, "?path=a.md")).json()) as { html: string };
  expect(a.html).toContain(`<a href="/${idOf(r)}/arch/d.md#ad-11-minimal">AD-11</a>`);
  expect(a.html).toContain("(unresolved ID)");
  const p = (await (await api(r, "?path=plain.md")).json()) as { html: string };
  expect(p.html).toContain("Plain");
  expect(readdirSync(r, { recursive: true }).sort()).toEqual(before);
});

test("Meta fields: title, mtime, words, linksOut", async () => {
  const r = folder({
    "m.md": "# Meta doc\n\nfive words in this [one](a.md) [two](a.md#x) [3](b.md)\n",
    "a.md": "a",
    "b.md": "b",
  });
  const body = (await (await api(r, "?path=m.md&linked=0")).json()) as {
    title: string;
    mtime: number;
    words: number;
    linksOut: number;
  };
  expect(body.title).toBe("Meta doc");
  expect(body.words).toBeGreaterThan(5);
  expect(body.linksOut).toBe(2);
  expect(Math.abs(Date.now() - body.mtime)).toBeLessThan(60_000);
});
