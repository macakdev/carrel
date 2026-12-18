import { type ChildProcess, spawn } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { snapshot } from "./fixture.js";

const fixture = join(import.meta.dirname, "fixtures", "basic");

async function waitForUrl(log: string): Promise<string> {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    try {
      const url = readFileSync(log, "utf8").trim().split("\n")[0];
      if (url) return url;
    } catch {
      // not written yet
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error("the opener log never got a URL");
}

test("the built CLI serves a page on 127.0.0.1", async ({ page }) => {
  const log = join(mkdtempSync(join(tmpdir(), "carrel-e2e-")), "opener.log");
  const before = snapshot(fixture);
  const child: ChildProcess = spawn(
    "node",
    [join(import.meta.dirname, "..", "dist", "cli", "main.js"), fixture, "--port", "0"],
    {
      env: { ...process.env, CARREL_OPENER: `log:${log}`, CARREL_STATE_DIR: `${log}.state` },
      stdio: "ignore",
    },
  );
  try {
    const url = await waitForUrl(log);
    expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);

    const hosts = new Set<string>();
    page.on("request", (req) => hosts.add(new URL(req.url()).hostname));
    await page.goto(url);
    await expect(page.getByText("One document, used by the start-up browser test.")).toBeVisible();
    await page.screenshot({ path: join(import.meta.dirname, "screenshots", "start.png") });

    expect([...hosts]).toEqual(["127.0.0.1"]);
    expect(snapshot(fixture)).toBe(before);
  } finally {
    child.kill("SIGTERM");
  }
});
