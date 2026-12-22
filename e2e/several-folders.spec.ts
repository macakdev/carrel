import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

const cli = join(import.meta.dirname, "..", "dist", "cli", "main.js");
const shots = join(import.meta.dirname, "screenshots");

function folder(work: string, name: string, title: string, extra = ""): string {
  const dir = join(work, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, "README.md"),
    `# ${title}\n\nThis is the ${name} folder. See R-011 for the rule.\n\n## R-011 Rule of ${name}\n\n## R-012 Second\n\n## R-013 Third\n\n${extra}\n`,
  );
  writeFileSync(join(dir, "notes.md"), `# Notes of ${name}\n\nOnly ${name} says this.\n`);
  return dir;
}

async function lines(log: string, n: number): Promise<string[]> {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    try {
      const got = readFileSync(log, "utf8").trim().split("\n").filter(Boolean);
      if (got.length >= n) return got;
    } catch {
      // not written yet
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error("the opener log never got the expected lines");
}

test("two folders in one tab, a third joins through a request file, URLs and Back work", async ({
  page,
}) => {
  const work = mkdtempSync(join(tmpdir(), "carrel-e2e-folders-"));
  const alpha = folder(work, "alpha", "Alpha home");
  const beta = folder(work, "beta", "Beta home");
  const gamma = folder(work, "gamma", "Gamma home");
  const log = join(work, "opener.log");
  const env = {
    ...process.env,
    CARREL_OPENER: `log:${log}`,
    CARREL_STATE_DIR: join(work, "state"),
  };
  const server: ChildProcess = spawn("node", [cli, alpha, beta, "--port", "0"], {
    env,
    stdio: "ignore",
  });
  try {
    const [url] = (await lines(log, 1)) as [string];
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(url);
    await expect(page.locator("article h1")).toHaveText("Alpha home");
    expect(new URL(page.url()).pathname).toBe("/alpha/README.md");

    // The dropdown: mouse
    const button = page.locator("button.folder-button");
    await expect(button).toBeEnabled();
    await button.click();
    const options = page.locator(".folder-option");
    await expect(options).toHaveCount(2);
    await expect(options.nth(0)).toContainText("alpha");
    await expect(options.nth(0).locator(".folder-choose")).toHaveAttribute("aria-current", "true");
    await expect(options.nth(1)).toContainText("beta");
    await expect(options.nth(0).locator(".folder-tile")).toHaveText("AL");
    await page.screenshot({ path: join(shots, "several-folders-dropdown.png") });

    // A same ID in two folders: each shows its own (checked before switching)
    await page.keyboard.press("Escape");
    await expect(options).toHaveCount(0);
    await expect(button).toBeFocused();
    await expect(
      page.locator('article a[href="/alpha/README.md#r-011-rule-of-alpha"]'),
    ).toHaveCount(1);

    // Keyboard: open, arrow, Enter
    await page.keyboard.press("ArrowDown");
    await expect(options).toHaveCount(2);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(page.locator("article h1")).toHaveText("Beta home");
    expect(new URL(page.url()).pathname).toBe("/beta/README.md");
    await expect(page.locator('article a[href="/beta/README.md#r-011-rule-of-beta"]')).toHaveCount(
      1,
    );
    await expect(page.locator("nav")).toContainText("notes.md");

    // Search stays in the folder
    await page.keyboard.press("Escape");
    await page.getByTestId("search-field").click();
    await page.locator(".search-dialog input").fill("alpha");
    await expect(page.getByTestId("search-empty")).toBeVisible();
    await page.keyboard.press("Escape");

    // A third folder joins the running server through a request file; no second tab
    const joined = spawnSync("node", [cli, gamma, "--port", "0"], { env, encoding: "utf8" });
    expect(joined.status).toBe(0);
    expect(joined.stdout).toContain("added gamma");
    expect(readFileSync(log, "utf8").trim().split("\n")).toHaveLength(1);
    await button.click();
    await expect(options).toHaveCount(3);
    await expect(options.nth(2)).toContainText("gamma");
    await options.nth(2).click();
    await expect(page.locator("article h1")).toHaveText("Gamma home");
    expect(new URL(page.url()).pathname).toBe("/gamma/README.md");

    // Back and reload
    await page.goBack();
    await expect(page.locator("article h1")).toHaveText("Beta home");
    expect(new URL(page.url()).pathname).toBe("/beta/README.md");
    await page.reload();
    await expect(page.locator("article h1")).toHaveText("Beta home");
    await page.goBack();
    await expect(page.locator("article h1")).toHaveText("Alpha home");

    // An old URL redirects to the first folder
    await page.goto(`${url}notes.md`);
    await expect(page.locator("article h1")).toHaveText("Notes of alpha");
    expect(new URL(page.url()).pathname).toBe("/alpha/notes.md");

    // An unknown path in a folder says so; the folder API refuses another folder's file
    const res = await page.request.get(
      `${url}api/alpha/doc?path=${encodeURIComponent("../beta/README.md")}`,
    );
    expect(res.status()).toBeGreaterThanOrEqual(400);

    // 799 px: the dropdown fits the viewport
    await page.setViewportSize({ width: 799, height: 720 });
    await page.locator("button.folder-button").click();
    await expect(page.locator(".folder-option")).toHaveCount(3);
    const box = await page.locator(".folder-menu").boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= 799).toBe(true);
    await page.screenshot({ path: join(shots, "several-folders-dropdown-799.png") });
  } finally {
    server.kill("SIGTERM");
  }
});
