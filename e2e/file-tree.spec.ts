import { type ChildProcess, spawn } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { MARKER, makeFixture, snapshot } from "./fixture.js";

const main = join(import.meta.dirname, "..", "dist", "cli", "main.js");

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

test("tree, URL, Back, reload, not found, keyboard, shell", async ({ page }) => {
  const work = mkdtempSync(join(tmpdir(), "carrel-tree-e2e-"));
  const fixture = join(work, "fixture");
  makeFixture(fixture);
  const before = snapshot(fixture);
  const child: ChildProcess = spawn("node", [main, fixture, "--port", "0"], {
    env: {
      ...process.env,
      CARREL_OPENER: `log:${join(work, "opener.log")}`,
      CARREL_STATE_DIR: join(work, "state"),
    },
    stdio: "ignore",
  });
  try {
    const base = (await waitForUrl(join(work, "opener.log"))).replace(/\/$/, "");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${base}/`);

    // Three zones, the tree, README current, URL replaced.
    await expect(page.getByText(MARKER)).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Files in fixture" })).toBeVisible();
    await expect(page.getByRole("tree")).toBeVisible();
    await expect(page.getByRole("complementary", { name: "On this page" })).toHaveCount(1);
    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.locator('a[aria-current="page"]')).toHaveText("README.md");
    expect(new URL(page.url()).pathname).toBe("/fixture/README.md");
    await page.screenshot({ path: join(import.meta.dirname, "screenshots", "reader-main.png") });

    // Keyboard: focus a folder, ArrowRight expands it.
    const folder = page.getByRole("treeitem", { name: "section-1" });
    await expect(folder).toHaveAttribute("aria-expanded", "false");
    await folder.focus();
    await page.keyboard.press("ArrowRight");
    await expect(folder).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("ArrowLeft");
    await expect(folder).toHaveAttribute("aria-expanded", "false");

    // Open a document from a folder: URL changes, Back returns.
    await page.getByRole("treeitem", { name: "section-0" }).locator("> .row").click();
    await page.getByRole("link", { name: "doc-0.md" }).click();
    await expect(page.getByRole("heading", { name: "Document 0" })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/fixture/section-0/doc-0.md");
    await page.goBack();
    await expect(page.getByText(MARKER)).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/fixture/README.md");
    await page.goForward();
    await expect(page.getByRole("heading", { name: "Document 0" })).toBeVisible();

    // Reload keeps the document and expands its folder.
    await page.reload();
    await expect(page.getByRole("heading", { name: "Document 0" })).toBeVisible();
    await expect(page.getByRole("treeitem", { name: "section-0" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await expect(page.locator('a[aria-current="page"]')).toHaveText("doc-0.md");

    // Unknown path.
    await page.goto(`${base}/nope.md`);
    await expect(page.getByText("was not found in this folder")).toContainText("nope.md");
    await expect(page.getByRole("tree")).toBeVisible();

    expect(snapshot(fixture)).toBe(before);
  } finally {
    child.kill("SIGTERM");
  }
});
