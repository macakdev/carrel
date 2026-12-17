import { type ChildProcess, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { snapshot } from "./fixture.js";

const fixture = join(import.meta.dirname, "fixtures", "outline");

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

test("the outline nests, scrolls on click, follows scrolling and hides without headings", async ({
  page,
}) => {
  const log = join(mkdtempSync(join(tmpdir(), "carrel-outline-")), "opener.log");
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
    await page.setViewportSize({ width: 1440, height: 800 });
    await page.goto(`${url}/`);
    const outline = page.getByRole("complementary", { name: "On this page" });
    await expect(outline).toBeVisible();

    // Nested h1-h4: h1 > h2 > h3 > h4, in document order.
    const links = outline.getByRole("link");
    await expect(links).toHaveText([
      "Outline fixture",
      "First section",
      "Nested one",
      "Nested two",
      "Deepest",
      "Second section",
      "Last section",
    ]);
    // h1 > h2 > h3 > h4 are four nested lists deep, and the two h3 are siblings.
    await expect(
      outline.locator(":scope > .outline > ul > li > ul > li > ul > li > ul > li > a"),
    ).toHaveText("Deepest");
    await expect(outline.locator(":scope > .outline > ul > li > ul > li > ul > li > a")).toHaveText(
      ["Nested one", "Nested two"],
    );

    // The first heading is current before any scrolling.
    await expect(outline.locator('a[aria-current="location"]')).toHaveText("Outline fixture");

    // Click scrolls the heading into view, sets the hash and the highlight, with no reload.
    await page.evaluate(() => {
      (window as unknown as { marker: string }).marker = "alive";
    });
    await outline.getByRole("link", { name: "Last section" }).click();
    await expect(page.getByRole("heading", { name: "Last section" })).toBeInViewport();
    expect(new URL(page.url()).hash).toBe("#last-section");
    await expect(outline.locator('a[aria-current="location"]')).toHaveText("Last section");
    await expect(outline.locator('a[aria-current="location"]')).toHaveCount(1);
    expect(await page.evaluate(() => (window as unknown as { marker?: string }).marker)).toBe(
      "alive",
    );

    // Scrolling back up moves the highlight.
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(outline.locator('a[aria-current="location"]')).toHaveText("Outline fixture");
    await page.evaluate(() => {
      const h = document.getElementById("nested-two");
      if (h) window.scrollTo(0, h.getBoundingClientRect().top + window.scrollY - 40);
    });
    await expect(outline.locator('a[aria-current="location"]')).toHaveText("Nested two");

    mkdirSync(join(import.meta.dirname, "screenshots"), { recursive: true });
    await page.screenshot({ path: join(import.meta.dirname, "screenshots", "outline-panel.png") });

    // A document without headings has no outline.
    await page.getByRole("link", { name: "plain page" }).click();
    await expect(page.getByText("This page has paragraphs only")).toBeVisible();
    await expect(page.getByRole("complementary", { name: "On this page" })).toHaveCount(0);
    await expect(page.getByText("On this page")).toHaveCount(0);

    // Back brings the outline back.
    await page.goBack();
    await expect(page.getByRole("complementary", { name: "On this page" })).toBeVisible();
  } finally {
    child.kill();
  }
  expect(snapshot(fixture)).toBe(before);
});
