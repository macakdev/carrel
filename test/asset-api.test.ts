import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { createApp } from "../src/server/app.js";
import { idOf } from "./folder-id.js";

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

const outer = mkdtempSync(join(tmpdir(), "carrel-asset-"));
const root = join(outer, "root");
mkdirSync(join(root, "img"), { recursive: true });
mkdirSync(join(root, ".hidden"));
writeFileSync(join(root, "img", "p.svg"), SVG);
writeFileSync(join(root, "img", "p.png"), PNG);
writeFileSync(join(root, "notes.md"), "x");
writeFileSync(join(root, ".hidden", "h.png"), PNG);
writeFileSync(join(outer, "secret.png"), PNG);
symlinkSync(join(outer, "secret.png"), join(root, "img", "link.png"));

function get(query: string) {
  const app = createApp({ root, uiDir: root });
  return app.request(`/api/${idOf(root)}/asset${query}`, { headers: { host: "127.0.0.1" } });
}

test("serves svg with type and bytes", async () => {
  const res = await get("?path=img/p.svg");
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toBe("image/svg+xml");
  expect(await res.text()).toBe(SVG);
});

test("serves png bytes", async () => {
  const res = await get("?path=img/p.png");
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toBe("image/png");
  expect(Buffer.from(await res.arrayBuffer()).equals(PNG)).toBe(true);
});

test("security headers", async () => {
  const res = await get("?path=img/p.svg");
  expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  expect(res.headers.get("content-security-policy")).toBe("sandbox");
  expect(res.headers.get("cache-control")).toBe("no-store");
});

test("rejects traversal, absolute, NUL, non-image, ignored directory", async () => {
  for (const p of ["../secret.png", "/etc/x.png", "img%00.png", "notes.md", ".hidden/h.png", ""]) {
    expect((await get(`?path=${p}`)).status, p).toBe(400);
  }
});

test("missing file is 404", async () => {
  expect((await get("?path=img/none.png")).status).toBe(404);
});

test("symlink leaving the folder is refused", async () => {
  expect((await get("?path=img/link.png")).status).toBe(400);
});
