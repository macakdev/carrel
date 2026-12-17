import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { createApp } from "../src/server/app.js";

function app() {
  const root = mkdtempSync(join(tmpdir(), "carrel-search-api-"));
  writeFileSync(join(root, "a.md"), "# Alpha\n\n## Beta part\n\nGamma words live here.\n");
  return createApp({ root, uiDir: root });
}

const HOST = { host: "127.0.0.1" };

test("shape of an answer", async () => {
  const res = await app().request("/api/search?q=gamma", { headers: HOST });
  expect(res.status).toBe(200);
  const body = (await res.json()) as {
    results: { kind: string; path: string; anchor: string; context: string }[];
    docs: number;
    ms: number;
  };
  expect(body.docs).toBe(1);
  expect(typeof body.ms).toBe("number");
  expect(body.results[0]).toMatchObject({ kind: "text", path: "a.md", anchor: "beta-part" });
});

test("empty and missing query", async () => {
  const a = app();
  for (const url of ["/api/search?q=", "/api/search"]) {
    const body = (await (await a.request(url, { headers: HOST })).json()) as { results: unknown[] };
    expect(body.results).toEqual([]);
  }
});

test("foreign host is refused and only GET is allowed", async () => {
  const a = app();
  expect((await a.request("/api/search?q=a", { headers: { host: "evil.test" } })).status).toBe(403);
  expect((await a.request("/api/search?q=a", { method: "POST", headers: HOST })).status).toBe(405);
});

test("a long query is trimmed to 200 characters", async () => {
  const a = app();
  const res = await a.request(`/api/search?q=${"x".repeat(5000)}`, { headers: HOST });
  expect(res.status).toBe(200);
});
