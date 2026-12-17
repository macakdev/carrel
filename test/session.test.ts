import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { createApp } from "../src/server/app.js";
import { readLock, removeLock, rootHash, stateDir, writeLock } from "../src/server/session/lock.js";
import { createSession } from "../src/server/session/session.js";

const tmp = () => mkdtempSync(join(tmpdir(), "carrel-session-"));
const host = { host: "127.0.0.1" };

test("the state directory follows the environment", () => {
  expect(stateDir({ CARREL_STATE_DIR: "/x" }, "darwin")).toBe("/x");
  expect(stateDir({ XDG_STATE_HOME: "/s" }, "linux")).toBe(join("/s", "carrel"));
  expect(stateDir({}, "darwin")).toMatch(/Library[\\/]Application Support[\\/]carrel$/);
  expect(stateDir({ LOCALAPPDATA: "/l" }, "win32")).toBe(join("/l", "carrel"));
});

test("a lock holds pid, port and rootHash and is removed only by its owner", () => {
  const dir = join(tmp(), "state");
  const hash = rootHash("/some/folder");
  expect(hash).toMatch(/^[0-9a-f]{16}$/);
  expect(hash).not.toBe(rootHash("/other/folder"));
  expect(readLock(dir, hash)).toBeNull();
  writeLock(dir, { pid: 4242, port: 4747, rootHash: hash });
  expect(JSON.parse(readFileSync(join(dir, `${hash}.json`), "utf8"))).toEqual({
    pid: 4242,
    port: 4747,
    rootHash: hash,
  });
  expect(readLock(dir, hash)).toEqual({ pid: 4242, port: 4747, rootHash: hash });
  removeLock(dir, hash, 1);
  expect(existsSync(join(dir, `${hash}.json`))).toBe(true);
  removeLock(dir, hash, 4242);
  expect(existsSync(join(dir, `${hash}.json`))).toBe(false);
});

test("a damaged lock is no lock", () => {
  const dir = tmp();
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "abc.json"), "{nope");
  expect(readLock(dir, "abc")).toBeNull();
  writeFileSync(join(dir, "abc.json"), JSON.stringify({ pid: 1, port: 2, rootHash: "other" }));
  expect(readLock(dir, "abc")).toBeNull();
});

test("the session counts pages and sends them the focus event", async () => {
  const s = createSession("h");
  const got: string[] = [];
  const leave = s.add((event) => void got.push(event));
  s.add(() => Promise.reject(new Error("gone")));
  expect(s.count()).toBe(2);
  expect(s.focus()).toBe(2);
  expect(got).toEqual(["focus"]);
  leave();
  expect(s.count()).toBe(1);
});

test("/api/session reports the folder and the page count; /focus asks the pages", async () => {
  const root = tmp();
  const session = createSession("abc123");
  const app = createApp({ root, uiDir: root, session });
  const a = await app.request("/api/session", { headers: host });
  expect(await a.json()).toMatchObject({ rootHash: "abc123", clients: 0 });
  let focused = 0;
  session.add(() => void focused++);
  const b = await app.request("/api/session/focus", { headers: host });
  expect(await b.json()).toEqual({ clients: 1 });
  expect(focused).toBe(1);
});

test("session routes answer loopback hosts only", async () => {
  const root = tmp();
  const app = createApp({ root, uiDir: root, session: createSession("h") });
  for (const path of ["/api/session", "/api/session/focus"]) {
    const res = await app.request(path, { headers: { host: "evil.example" } });
    expect(res.status).toBe(403);
  }
});
