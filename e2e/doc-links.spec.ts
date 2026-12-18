import { type ChildProcess, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { snapshot } from "./fixture.js";

const fixture = join(import.meta.dirname, "fixtures", "links");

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

test("links open in place, broken ones are inert, external ones open a new tab", async ({
  page,
}) => {
  const log = join(mkdtempSync(join(tmpdir(), "carrel-links-")), "opener.log");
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
    await page.setViewportSize({ width: 1280, height: 600 });
    await page.goto(`${url}/`);
    await expect(page.getByRole("heading", { name: "Links" })).toBeVisible();
    await page.evaluate(() => {
      (window as unknown as { marker: string }).marker = "alive";
    });

    // Anchor link opens in place and scrolls.
    await page.getByTestId("doc").getByRole("link", { name: "second" }).click();
    await expect(page.getByRole("heading", { name: "Deep section" })).toBeInViewport();
    expect(new URL(page.url()).pathname + new URL(page.url()).hash).toBe(
      "/links/docs/second.md#deep-section",
    );
    expect(await page.evaluate(() => (window as unknown as { marker?: string }).marker)).toBe(
      "alive",
    );

    // Back returns to the start page.
    await page.goBack();
    await expect(page.getByRole("heading", { name: "Links" })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/links/README.md");

    // A link with ../ resolves to the start page itself.
    await expect(page.getByTestId("doc").getByRole("link", { name: "up" })).toHaveAttribute(
      "href",
      "/links/README.md",
    );

    // Broken link: marked by icon and text, inert.
    const broken = page.locator("span.broken-link");
    await expect(broken).toHaveCount(1);
    await expect(broken).toContainText("gone");
    await expect(broken).toContainText("\u26a0");
    await expect(broken).toContainText("(broken link)");
    await expect(broken).toHaveAttribute("title", /^Broken link:/);
    const urlBefore = page.url();
    await broken.click();
    expect(page.url()).toBe(urlBefore);
    await expect(page.getByRole("heading", { name: "Links" })).toBeVisible();
    mkdirSync(join(import.meta.dirname, "screenshots"), { recursive: true });
    await page.screenshot({ path: join(import.meta.dirname, "screenshots", "broken-link.png") });

    // External link attributes.
    const ext = page.getByRole("link", { name: "external" });
    await expect(ext).toHaveAttribute("target", "_blank");
    await expect(ext).toHaveAttribute("rel", "noopener noreferrer");
  } finally {
    child.kill();
  }
  expect(snapshot(fixture)).toBe(before);
});
