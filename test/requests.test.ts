import { mkdtempSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { watchRequests, writeRequest } from "../src/server/session/requests.js";
import { makeFolder } from "./two-folders.js";

const closers: Array<() => Promise<void>> = [];
afterEach(async () => {
  for (const c of closers.splice(0)) await c();
});

const state = () => mkdtempSync(join(tmpdir(), "carrel-req-state-"));

async function until(cond: () => boolean): Promise<void> {
  const end = Date.now() + 4000;
  while (!cond()) {
    if (Date.now() > end) throw new Error("timed out");
    await new Promise((r) => setTimeout(r, 20));
  }
}

test("Request file mode: directory 0700, file 0600, no temp file left", () => {
  const dir = state();
  const folder = makeFolder("f", {});
  writeRequest(dir, folder);
  const reqs = join(dir, "requests");
  expect(statSync(reqs).mode & 0o777).toBe(0o700);
  const files = readdirSync(reqs);
  expect(files).toHaveLength(1);
  expect(files[0]).toMatch(/\.json$/);
  expect(statSync(join(reqs, files[0] as string)).mode & 0o777).toBe(0o600);
});

test("the watcher takes a request, deletes it and names the folder", async () => {
  const dir = state();
  const got: string[] = [];
  closers.push(watchRequests(dir, (p) => void got.push(p)));
  const folder = makeFolder("f", {});
  writeRequest(dir, folder);
  await until(() => got.length === 1);
  expect(got[0]).toBe(folder);
  await until(() => readdirSync(join(dir, "requests")).length === 0);
});

test("a request waiting before the server starts is handled", async () => {
  const dir = state();
  const folder = makeFolder("f", {});
  writeRequest(dir, folder);
  const got: string[] = [];
  closers.push(watchRequests(dir, (p) => void got.push(p)));
  await until(() => got.length === 1);
});

test("Bad request file: malformed, relative, missing or not a directory is dropped and deleted", async () => {
  const dir = state();
  const got: string[] = [];
  closers.push(watchRequests(dir, (p) => void got.push(p)));
  const reqs = join(dir, "requests");
  const file = join(dir, "plain.txt");
  writeFileSync(file, "x");
  writeFileSync(join(reqs, "1.json"), "{nope");
  writeFileSync(join(reqs, "2.json"), JSON.stringify({ path: "relative/dir" }));
  writeFileSync(join(reqs, "3.json"), JSON.stringify({ path: join(dir, "missing") }));
  writeFileSync(join(reqs, "4.json"), JSON.stringify({ path: file }));
  writeFileSync(join(reqs, "5.json"), JSON.stringify({ nope: 1 }));
  await until(() => readdirSync(reqs).length === 0);
  expect(got).toEqual([]);
});
