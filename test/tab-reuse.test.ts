import { existsSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { type RunResult, run } from "../src/cli/main.js";
import { readLock, rootHash } from "../src/server/session/lock.js";

const tmp = (p: string) => mkdtempSync(join(tmpdir(), p));

const closers: Array<() => Promise<void> | void> = [];
afterEach(async () => {
  for (const c of closers.splice(0).reverse()) await c();
});

interface Setup {
  folder: string;
  state: string;
  log: string;
  env: Record<string, string>;
}

function setup(): Setup {
  const folder = tmp("carrel-reuse-folder-");
  writeFileSync(join(folder, "a.md"), "# A\n");
  const state = tmp("carrel-reuse-state-");
  const log = join(tmp("carrel-reuse-log-"), "opener.log");
  return { folder, state, log, env: { CARREL_STATE_DIR: state, CARREL_OPENER: `log:${log}` } };
}

async function carrel(s: Setup, folder = s.folder) {
  const out: string[] = [];
  const err: string[] = [];
  const r: RunResult = await run([folder, "--port", "0"], s.env, {
    out: (l) => out.push(l),
    err: (l) => err.push(l),
    cwd: s.folder,
  });
  if (r.close) closers.push(r.close);
  return { r, out, err };
}

const opened = (log: string): string[] =>
  existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").filter(Boolean) : [];

function urlOf(out: string[]): string {
  const url = /(http:\/\/127\.0\.0\.1:\d+\/)/.exec(out.join("\n"))?.[1];
  if (!url) throw new Error(`no URL in ${JSON.stringify(out)}`);
  return url;
}

/** A page: an SSE client of /api/events that keeps the events it receives. */
async function page(url: string) {
  const ctl = new AbortController();
  const res = await fetch(`${url}api/events`, { signal: ctl.signal });
  const reader = (res.body as ReadableStream<Uint8Array>).getReader();
  const dec = new TextDecoder();
  const state = { text: "" };
  void (async () => {
    try {
      for (;;) {
        const r = await reader.read();
        if (r.done) return;
        state.text += dec.decode(r.value);
      }
    } catch {
      // aborted
    }
  })();
  const until = async (needle: string): Promise<void> => {
    const end = Date.now() + 4000;
    while (!state.text.includes(needle)) {
      if (Date.now() > end) throw new Error(`never saw ${needle} in ${state.text}`);
      await new Promise((r) => setTimeout(r, 20));
    }
  };
  await until("event: hello");
  closers.push(() => ctl.abort());
  return { state, until, leave: () => ctl.abort() };
}

async function waitForClients(url: string, n: number): Promise<void> {
  const end = Date.now() + 4000;
  for (;;) {
    const body = (await (await fetch(`${url}api/session`)).json()) as { clients: number };
    if (body.clients === n) return;
    if (Date.now() > end) throw new Error(`clients stayed at ${body.clients}, wanted ${n}`);
    await new Promise((r) => setTimeout(r, 20));
  }
}

test("a first run opens once and writes the lock; closing removes it", async () => {
  const s = setup();
  const first = await carrel(s);
  const hash = rootHash(realpathSync(s.folder));
  const lock = readLock(s.state, hash);
  expect(lock).toMatchObject({ pid: process.pid, rootHash: hash });
  expect(`http://127.0.0.1:${lock?.port}/`).toBe(urlOf(first.out));
  expect(opened(s.log)).toEqual([urlOf(first.out)]);
  await first.r.close?.();
  expect(readLock(s.state, hash)).toBeNull();
});

test("a repeat run with a connected page opens nothing, says already open and focuses the page", async () => {
  const s = setup();
  const first = await carrel(s);
  const url = urlOf(first.out);
  const p = await page(url);
  await waitForClients(url, 1);

  const again = await carrel(s);
  expect(again.r.code).toBe(0);
  expect(again.r.close).toBeUndefined();
  expect(again.out.join("\n")).toContain("already open");
  expect(again.out.join("\n")).not.toMatch(/brought|raised|focused/i);
  expect(opened(s.log)).toEqual([url]);
  await p.until("event: focus");
});

test("a repeat run with no page connected opens the live server once, starting no second one", async () => {
  const s = setup();
  const first = await carrel(s);
  const url = urlOf(first.out);
  const again = await carrel(s);
  expect(again.r.code).toBe(0);
  expect(again.r.close).toBeUndefined();
  expect(opened(s.log)).toEqual([url, url]);
});

test("once the page has left, a run opens a tab again", async () => {
  const s = setup();
  const first = await carrel(s);
  const url = urlOf(first.out);
  const p = await page(url);
  await waitForClients(url, 1);
  p.leave();
  await waitForClients(url, 0);
  await carrel(s);
  expect(opened(s.log)).toEqual([url, url]);
});

test("a different folder gets its own server and lock", async () => {
  const s = setup();
  const other = tmp("carrel-reuse-other-");
  writeFileSync(join(other, "b.md"), "# B\n");
  const a = await carrel(s);
  const p = await page(urlOf(a.out));
  await waitForClients(urlOf(a.out), 1);
  const b = await carrel(s, other);
  expect(b.r.close).toBeDefined();
  expect(urlOf(b.out)).not.toBe(urlOf(a.out));
  expect(opened(s.log)).toEqual([urlOf(a.out), urlOf(b.out)]);
  expect(readLock(s.state, rootHash(realpathSync(s.folder)))).not.toBeNull();
  expect(readLock(s.state, rootHash(realpathSync(other)))).not.toBeNull();
  p.leave();
});

test("a stale lock is ignored and replaced", async () => {
  const s = setup();
  const hash = rootHash(realpathSync(s.folder));
  const { writeLock } = await import("../src/server/session/lock.js");
  writeLock(s.state, { pid: 999999, port: 1, rootHash: hash });
  const first = await carrel(s);
  expect(first.r.close).toBeDefined();
  expect(readLock(s.state, hash)?.pid).toBe(process.pid);
  expect(opened(s.log)).toEqual([urlOf(first.out)]);
});
