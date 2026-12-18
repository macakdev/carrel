import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { renderMarkdown } from "../src/core/render.js";
import { createApp } from "../src/server/app.js";
import { idOf } from "./folder-id.js";

const CORPUS = join(import.meta.dirname, "corpus");
const files = readdirSync(CORPUS).filter((f) => f.endsWith(".md"));

const BAD_TAGS = /<\s*(script|iframe|object|embed|form|style|svg|meta|input)\b/i;
const BAD_ATTRS = /\son[a-z]+\s*=/i;
const BAD_SCHEMES = /(href|src)\s*=\s*"\s*(javascript|data|file|vbscript):/i;

function expectClean(html: string): void {
  expect(html).not.toMatch(BAD_TAGS);
  expect(html).not.toMatch(BAD_ATTRS);
  expect(html).not.toMatch(BAD_SCHEMES);
}

describe("render", () => {
  test("the corpus is not empty", () => expect(files.length).toBeGreaterThanOrEqual(10));
  for (const f of files) {
    test(`${f} is sanitised`, () => {
      expectClean(renderMarkdown(readFileSync(join(CORPUS, f), "utf8"), f));
    });
  }
  test("tr keeps an id but loses event handlers and styles", () => {
    const html = renderMarkdown(readFileSync(join(CORPUS, "tr-id.md"), "utf8"), "tr-id.md");
    expect(html).toContain('<tr id="raw">');
    expect(html).not.toMatch(/onclick|style=/i);
  });
  test("a safe link survives", () => {
    const html = renderMarkdown(readFileSync(join(CORPUS, "js-links.md"), "utf8"), "js-links.md");
    expect(html).toContain('href="https://example.com"');
  });
});

describe("http", () => {
  const base = mkdtempSync(join(tmpdir(), "carrel-hostile-"));
  const root = join(base, "root");
  const outside = join(base, "outside");
  mkdirSync(root);
  mkdirSync(outside);
  cpSync(CORPUS, root, { recursive: true });
  writeFileSync(join(base, "secret.md"), "TOP-SECRET");
  writeFileSync(join(outside, "x.md"), "TOP-SECRET");
  symlinkSync(join(base, "secret.md"), join(root, "link.md"));
  symlinkSync(outside, join(root, "out"));
  const app = createApp({ root, uiDir: root });
  const req = (path: string, init: RequestInit = {}, host = "127.0.0.1") =>
    app.request(path, { ...init, headers: { host } });

  for (const f of files) {
    test(`/api/doc ${f} is sanitised`, async () => {
      const res = await req(`/api/${idOf(root)}/doc?path=${encodeURIComponent(f)}`);
      expect(res.status).toBe(200);
      expectClean(((await res.json()) as { html: string }).html);
    });
  }

  test("../ and outside symlinks are refused", async () => {
    for (const p of ["../secret.md", "..%2Fsecret.md", "link.md", "out/x.md", "/etc/passwd"]) {
      const res = await req(`/api/${idOf(root)}/doc?path=${encodeURIComponent(p)}`);
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(await res.text()).not.toContain("TOP-SECRET");
    }
  });

  test("non-GET is refused", async () => {
    for (const method of ["POST", "PUT", "DELETE", "PATCH"]) {
      expect((await req(`/api/${idOf(root)}/doc`, { method })).status).toBe(405);
    }
  });

  test("a bad Host is refused", async () => {
    expect((await req(`/api/${idOf(root)}/doc`, {}, "evil.example")).status).toBe(403);
    expect((await req(`/api/${idOf(root)}/doc`, {}, "127.0.0.1.evil.example")).status).toBe(403);
  });
});
