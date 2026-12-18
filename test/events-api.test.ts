import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { createApp } from "../src/server/app.js";
import { createWatcher, type Watcher } from "../src/server/watch/watcher.js";
import { idOf } from "./folder-id.js";

const open: Watcher[] = [];
afterEach(async () => {
  for (const w of open.splice(0)) await w.close();
});

async function setup() {
  const root = mkdtempSync(join(tmpdir(), "carrel-events-"));
  writeFileSync(join(root, "a.md"), "# A\n");
  const watcher = createWatcher(root);
  open.push(watcher);
  await watcher.ready;
  // The per-file watches follow `ready` a little later; a write before that is reported as
  // "added" instead of "changed".
  await new Promise((r) => setTimeout(r, 250));
  return { root, app: createApp({ root, uiDir: root, watcher }) };
}

async function readUntil(res: Response, needle: string): Promise<string> {
  const reader = (res.body as ReadableStream<Uint8Array>).getReader();
  const dec = new TextDecoder();
  let text = "";
  const end = Date.now() + 4000;
  while (!text.includes(needle) && Date.now() < end) {
    const r = await Promise.race([
      reader.read(),
      new Promise<null>((done) => setTimeout(() => done(null), 200)),
    ]);
    if (r && !r.done) text += dec.decode(r.value);
  }
  await reader.cancel();
  return text;
}

test("the stream says hello, then names a changed file", async () => {
  const { root, app } = await setup();
  const res = await app.request("/api/events", { headers: { host: "127.0.0.1" } });
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toContain("text/event-stream");
  setTimeout(() => writeFileSync(join(root, "a.md"), "# A edited\n"), 100);
  const text = await readUntil(res, '"paths"');
  expect(text).toContain("event: hello");
  expect(text).toContain("event: change");
  expect(text).toContain(`data: {"folder":"${idOf(root)}","paths":["a.md"],"tree":false}`);
});

test("a foreign host gets 403", async () => {
  const { app } = await setup();
  const res = await app.request("/api/events", { headers: { host: "evil.example" } });
  expect(res.status).toBe(403);
});

test("a server without a watcher still answers the stream (nothing is watched until a folder is opened)", async () => {
  const root = mkdtempSync(join(tmpdir(), "carrel-events-"));
  const app = createApp({ root, uiDir: root });
  const res = await app.request("/api/events", { headers: { host: "127.0.0.1" } });
  expect(res.status).toBe(200);
  await res.body?.cancel();
});
