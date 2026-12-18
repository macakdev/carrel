import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

const fixture = join(import.meta.dirname, "fixtures", "basic");
const cli = join(import.meta.dirname, "..", "dist", "cli", "main.js");

async function waitForLine(log: string, count: number): Promise<string[]> {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    try {
      const lines = readFileSync(log, "utf8").trim().split("\n").filter(Boolean);
      if (lines.length >= count) return lines;
    } catch {
      // not written yet
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error("the opener log never got the expected lines");
}

test("a repeat run with the page open opens nothing, says already open and flashes the title", async ({
  page,
}) => {
  const work = mkdtempSync(join(tmpdir(), "carrel-e2e-reuse-"));
  const folder = join(work, "docs");
  cpSync(fixture, folder, { recursive: true });
  const log = join(work, "opener.log");
  const env = {
    ...process.env,
    CARREL_OPENER: `log:${log}`,
    CARREL_STATE_DIR: join(work, "state"),
  };
  const first: ChildProcess = spawn("node", [cli, folder, "--port", "0"], { env, stdio: "ignore" });
  try {
    const [url] = await waitForLine(log, 1);
    await page.goto(url as string);
    await expect(page.getByText("One document, used by the start-up browser test.")).toBeVisible();
    await expect(page.getByText("Live", { exact: true })).toBeVisible();
    // The title settles in two steps: the document's alone, then with the folder once the tree is in.
    // Capture it only when it is final, or a slow tree makes the flash expectation below stale.
    await expect.poll(() => page.title()).toBe("Basic fixture · docs");
    const title = await page.title();

    const again = spawnSync("node", [cli, folder, "--port", "0"], { env, encoding: "utf8" });
    expect(again.status).toBe(0);
    expect(again.stdout).toContain("already open");
    expect(readFileSync(log, "utf8").trim().split("\n")).toHaveLength(1);

    await expect.poll(() => page.title()).toBe(`● ${title}`);
    await page.screenshot({ path: join(import.meta.dirname, "screenshots", "tab-reuse.png") });
    await expect.poll(() => page.title(), { timeout: 8000 }).toBe(title);
  } finally {
    first.kill("SIGTERM");
  }
});

test("with no page open a repeat run opens the live server once; another folder joins it", async () => {
  const work = mkdtempSync(join(tmpdir(), "carrel-e2e-reuse-"));
  const a = join(work, "a");
  const b = join(work, "b");
  cpSync(fixture, a, { recursive: true });
  cpSync(fixture, b, { recursive: true });
  const log = join(work, "opener.log");
  const env = {
    ...process.env,
    CARREL_OPENER: `log:${log}`,
    CARREL_STATE_DIR: join(work, "state"),
  };
  const children: ChildProcess[] = [];
  try {
    children.push(spawn("node", [cli, a, "--port", "0"], { env, stdio: "ignore" }));
    const [urlA] = await waitForLine(log, 1);

    const again = spawnSync("node", [cli, a, "--port", "0"], { env, encoding: "utf8" });
    expect(again.status).toBe(0);
    expect((await waitForLine(log, 2))[1]).toBe(urlA);

    const joined = spawnSync("node", [cli, b, "--port", "0"], { env, encoding: "utf8" });
    expect(joined.status).toBe(0);
    const lines = await waitForLine(log, 3);
    expect(lines[2]).toBe(`${urlA}b/`);
  } finally {
    for (const c of children) c.kill("SIGTERM");
  }
});
