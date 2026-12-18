import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { createApp } from "../src/server/app.js";
import { readLock, removeLock, stateDir, writeLock } from "../src/server/session/lock.js";
import { createSession } from "../src/server/session/session.js";

const tmp = () => mkdtempSync(join(tmpdir(), "carrel-session-"));
const host = { host: "127.0.0.1" };

test("the state directory follows the environment", () => {
  expect(stateDir({ CARREL_STATE_DIR: "/x" }, "darwin")).toBe("/x");
  expect(stateDir({ XDG_STATE_HOME: "/s" }, "linux")).toBe(join("/s", "carrel"));
  expect(stateDir({}, "darwin")).toMatch(/Library[\\/]Application Support[\\/]carrel$/);
  expect(stateDir({ LOCALAPPDATA: "/l" }, "win32")).toBe(join("/l", "carrel"));
});

test("Lock written and removed: one server.json with pid and port, removed only by its owner", () => {
  const dir = join(tmp(), "state");
  expect(readLock(dir)).toBeNull();
  writeLock(dir, { pid: 4242, port: 4747 });
  expect(JSON.parse(readFileSync(join(dir, "server.json"), "utf8"))).toEqual({
    pid: 4242,
    port: 4747,
  });
  expect(readLock(dir)).toEqual({ pid: 4242, port: 4747 });
  removeLock(dir, 1);
  expect(existsSync(join(dir, "server.json"))).toBe(true);
  removeLock(dir, 4242);
  expect(existsSync(join(dir, "server.json"))).toBe(false);
});

test("a damaged lock is no lock", () => {
  const dir = tmp();
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "server.json"), "{nope");
  expect(readLock(dir)).toBeNull();
  writeFileSync(join(dir, "server.json"), JSON.stringify({ pid: "x", port: 2 }));
  expect(readLock(dir)).toBeNull();
});

test("the session counts pages and sends them the focus event", async () => {
  const s = createSession();
  const got: string[] = [];
  const leave = s.add((event) => void got.push(event));
  s.add(() => Promise.reject(new Error("gone")));
  expect(s.count()).toBe(2);
  expect(s.focus()).toBe(2);
  expect(got).toEqual(["focus"]);
  leave();
  expect(s.count()).toBe(1);
});

test("/api/session reports the folders and the page count; /focus asks the pages", async () => {
  const root = tmp();
  const session = createSession();
  const app = createApp({ root, uiDir: root, session });
  const a = await app.request("/api/session", { headers: host });
  expect(await a.json()).toMatchObject({
    pid: process.pid,
    clients: 0,
    folders: [{ path: realpathSync(root) }],
  });
  let focused = 0;
  session.add(() => void focused++);
  const b = await app.request("/api/session/focus", { headers: host });
  expect(await b.json()).toEqual({ clients: 1 });
  expect(focused).toBe(1);
});

test("session routes answer loopback hosts only", async () => {
  const root = tmp();
  const app = createApp({ root, uiDir: root, session: createSession() });
  for (const path of ["/api/session", "/api/session/focus"]) {
    const res = await app.request(path, { headers: { host: "evil.example" } });
    expect(res.status).toBe(403);
  }
});
