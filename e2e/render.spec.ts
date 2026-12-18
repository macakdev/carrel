import { type ChildProcess, spawn } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { snapshot } from "./fixture.js";

const fixture = join(import.meta.dirname, "fixtures", "rendered");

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

test("the fixture document renders safely", async ({ page }) => {
  const log = join(mkdtempSync(join(tmpdir(), "carrel-render-")), "opener.log");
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
    const hosts = new Set<string>();
    page.on("request", (req) => hosts.add(new URL(req.url()).hostname));
    await page.goto(url);

    await expect(page.locator("article > table")).toBeVisible();
    await expect(page.locator("article input[type=checkbox]")).toHaveCount(2);
    await expect(page.locator("article input[type=checkbox]").nth(1)).toBeChecked();
    const front = page.locator("details.frontmatter");
    await expect(front).toHaveCount(1);
    expect(await front.evaluate((el) => (el as HTMLDetailsElement).open)).toBe(false);

    const logo = page.locator('article img[alt="logo"]');
    await expect(logo).toBeVisible();
    await expect
      .poll(() => logo.evaluate((el) => (el as HTMLImageElement).naturalWidth))
      .toBeGreaterThan(0);

    expect(
      await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned),
    ).toBeUndefined();
    await page.screenshot({
      path: join(import.meta.dirname, "screenshots", "render-markdown.png"),
      fullPage: true,
    });

    expect([...hosts]).toEqual(["127.0.0.1"]);
    expect(snapshot(fixture)).toBe(before);
  } finally {
    child.kill("SIGTERM");
  }
});
