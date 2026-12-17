import { type ChildProcess, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { snapshot } from "./fixture.js";

const fixture = join(import.meta.dirname, "fixtures", "outline");
const shots = join(import.meta.dirname, "screenshots");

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

test("below 800 px the tree and outline fold behind buttons and return when widened", async ({
  page,
}) => {
  const log = join(mkdtempSync(join(tmpdir(), "carrel-narrow-")), "opener.log");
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
    const url = (await waitForUrl(log)).replace(/\/$/, "");
    mkdirSync(shots, { recursive: true });

    const tree = page.getByRole("navigation", { name: /^Files in/ });
    const outline = page.getByRole("complementary", { name: "On this page" });
    const filesButton = page.getByRole("button", { name: "Files" });
    const outlineButton = page.getByRole("button", { name: "On this page" });
    const article = page.locator("main > article");

    // 800 px: three zones, no buttons.
    await page.setViewportSize({ width: 800, height: 700 });
    await page.goto(`${url}/`);
    await expect(article).toBeVisible();
    await expect(tree).toBeVisible();
    await expect(outline).toBeVisible();
    await expect(filesButton).toBeHidden();
    await expect(outlineButton).toBeHidden();
    const wideMeasure = await article.evaluate((el) => el.getBoundingClientRect().width);
    await page.screenshot({ path: join(shots, "narrow-layout-800.png") });

    // 799 px: folded, the two buttons show, the measure of the text is unchanged.
    await page.setViewportSize({ width: 799, height: 700 });
    await expect(tree).toBeHidden();
    await expect(outline).toBeHidden();
    await expect(filesButton).toBeVisible();
    await expect(outlineButton).toBeVisible();
    await expect(filesButton).toHaveAttribute("aria-expanded", "false");
    const narrowMeasure = await article.evaluate((el) => el.getBoundingClientRect().width);
    expect(narrowMeasure).toBeGreaterThanOrEqual(Math.min(wideMeasure, 799 - 32) - 1);
    expect(await article.evaluate((el) => getComputedStyle(el).maxWidth)).not.toBe("none");
    await page.screenshot({ path: join(shots, "narrow-layout-799.png") });

    // Keyboard only: Tab to Files, Enter opens the overlay, Escape closes it and returns focus.
    await filesButton.focus();
    await page.keyboard.press("Enter");
    await expect(tree).toBeVisible();
    await expect(filesButton).toHaveAttribute("aria-expanded", "true");
    await expect(tree.locator('[tabindex="0"]')).toBeFocused();
    // The overlay reaches the bottom of the window.
    const box = await tree.boundingBox();
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeGreaterThanOrEqual(700 - 1);
    await page.screenshot({ path: join(shots, "narrow-layout-overlay.png") });
    await page.keyboard.press("Escape");
    await expect(tree).toBeHidden();
    await expect(filesButton).toBeFocused();

    // Choosing a file closes the overlay and shows it.
    await filesButton.click();
    await tree.getByRole("link", { name: "plain.md" }).click();
    await expect(tree).toBeHidden();
    await expect(page.getByText("This page has paragraphs only")).toBeVisible();
    // A document without headings has no outline button.
    await expect(outlineButton).toHaveCount(0);
    await page.goBack();
    await expect(outlineButton).toBeVisible();

    // The outline opens as an overlay; only one overlay at a time; a scrim click closes it.
    await outlineButton.click();
    await expect(outline).toBeVisible();
    await expect(outlineButton).toHaveAttribute("aria-expanded", "true");
    await filesButton.click();
    await expect(tree).toBeVisible();
    await expect(outline).toBeHidden();
    await page.mouse.click(790, 400);
    await expect(tree).toBeHidden();

    // Choosing a heading closes the outline overlay and scrolls to it.
    await outlineButton.click();
    await outline.getByRole("link", { name: "Last section" }).click();
    await expect(outline).toBeHidden();
    await expect(page.getByRole("heading", { name: "Last section" })).toBeInViewport();

    // Widening with an overlay open restores three zones and drops the overlay.
    await filesButton.click();
    await expect(tree).toBeVisible();
    await page.setViewportSize({ width: 800, height: 700 });
    await expect(tree).toBeVisible();
    await expect(outline).toBeVisible();
    await expect(filesButton).toBeHidden();
    await expect(page.locator(".scrim")).toHaveCount(0);
    // Narrowing again starts folded.
    await page.setViewportSize({ width: 799, height: 700 });
    await expect(tree).toBeHidden();
  } finally {
    child.kill();
  }
  expect(snapshot(fixture)).toBe(before);
});
