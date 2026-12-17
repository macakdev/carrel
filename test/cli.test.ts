import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { run } from "../src/cli/main.js";

function io(cwd: string) {
  const out: string[] = [];
  const err: string[] = [];
  return {
    out,
    err,
    io: { out: (l: string) => out.push(l), err: (l: string) => err.push(l), cwd },
  };
}

const tmp = () => mkdtempSync(join(tmpdir(), "carrel-cli-"));
/** Lock files go to a temp state folder, never to the real one. */
const state = (extra: Record<string, string> = {}) => ({ CARREL_STATE_DIR: tmp(), ...extra });

test("a missing folder is one stderr line and exit code 1", async () => {
  const dir = tmp();
  const t = io(dir);
  const r = await run([join(dir, "nope"), "--no-open"], state(), t.io);
  expect(r.code).toBe(1);
  expect(t.err).toEqual([`carrel: folder not found: ${join(dir, "nope")}`]);
  expect(t.out).toEqual([]);
});

test("a file instead of a folder is one stderr line and exit code 1", async () => {
  const dir = tmp();
  const file = join(dir, "a.md");
  writeFileSync(file, "x");
  const t = io(dir);
  const r = await run([file], {}, t.io);
  expect(r.code).toBe(1);
  expect(t.err).toEqual([`carrel: not a folder: ${file}`]);
});

test("no folder serves the current directory; --no-open opens nothing", async () => {
  const dir = tmp();
  const log = join(dir, "opener.log");
  const t = io(dir);
  const r = await run(["--port", "0", "--no-open"], state({ CARREL_OPENER: `log:${log}` }), t.io);
  try {
    expect(r.code).toBe(0);
    expect(t.out[0]).toMatch(
      new RegExp(`^carrel: serving .*${dir.split("/").pop()} at http://127\\.0\\.0\\.1:\\d+/$`),
    );
    expect(() => readFileSync(log)).toThrow();
  } finally {
    await r.close?.();
  }
});

test("CARREL_OPENER=log:<file> appends the printed URL", async () => {
  const dir = tmp();
  const log = join(dir, "opener.log");
  const t = io(dir);
  const r = await run(["--port", "0"], state({ CARREL_OPENER: `log:${log}` }), t.io);
  try {
    const url = /at (http:\/\/\S+)$/.exec(t.out.at(-1) ?? "")?.[1];
    expect(url).toBeTruthy();
    expect(readFileSync(log, "utf8")).toBe(`${url}\n`);
  } finally {
    await r.close?.();
  }
});

test("a busy port is said in one line and the next one is used", async () => {
  const dir = tmp();
  const holder = createServer();
  await new Promise<void>((res) => holder.listen(0, "127.0.0.1", res));
  const busy = (holder.address() as { port: number }).port;
  const t = io(dir);
  const r = await run(["--port", String(busy), "--no-open"], state(), t.io);
  try {
    // The next port may be taken by a parallel test's server; any later one is fine.
    const using = Number(
      new RegExp(`^carrel: port ${busy} is busy, using (\\d+)$`).exec(t.out[0] ?? "")?.[1],
    );
    expect(using).toBeGreaterThan(busy);
    expect(t.out).toHaveLength(2);
  } finally {
    await r.close?.();
    holder.close();
  }
});

test("--version prints the version", async () => {
  const t = io(tmp());
  const r = await run(["--version"], {}, t.io);
  expect(r.code).toBe(0);
  expect(t.out[0]).toMatch(/^\d+\.\d+\.\d+$/);
});
