import { type ChildProcess, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { snapshot } from "./fixture.js";

const fixture = join(import.meta.dirname, "fixtures", "search");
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

test("palette: keyboard, click, empty state, focus return, header order", async ({ page }) => {
  const log = join(mkdtempSync(join(tmpdir(), "carrel-search-")), "opener.log");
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
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${url}/`);
    await expect(page.locator("main > article")).toBeVisible();

    // Header order: brand, search field, then Live directly before the theme toggle.
    const x = async (sel: string) => (await page.locator(sel).boundingBox())?.x ?? -1;
    const brand = await x("header .brand");
    const field = await x("[data-testid=search-field]");
    const live = await x("[data-testid=live]");
    const toggle = await x("[data-testid=theme-toggle]");
    expect(brand).toBeLessThan(field);
    expect(field).toBeLessThan(live);
    expect(live).toBeLessThan(toggle);
    const kids = await page
      .locator(".header-end > *:visible")
      .evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")));
    expect(kids).toEqual(["live", "theme-toggle"]);
    await expect(page.locator("[data-testid=search-field]")).toContainText("Search in search/");

    const dialog = page.getByRole("dialog", { name: "Search" });
    const input = page.getByRole("combobox");
    const fieldButton = page.locator("[data-testid=search-field]");

    // The header field opens it; Esc closes it and focus returns to the field.
    await fieldButton.focus();
    await page.keyboard.press("Enter");
    await expect(dialog).toBeVisible();
    await expect(input).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(fieldButton).toBeFocused();

    // Ctrl+K, type, arrow, Enter: opens a result.
    await page.keyboard.press("Control+k");
    await expect(input).toBeFocused();
    await expect(dialog).toBeVisible();
    await page.keyboard.type("folder");
    const options = page.getByRole("option");
    await expect(options.first()).toBeVisible();
    await expect(options).toHaveCount(2);
    await page.screenshot({ path: join(shots, "search.png") });
    await page.keyboard.press("ArrowDown");
    await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/(README\.md|guide\/install\.md)#/);

    // Text match: the heading is in view and the URL carries the fragment.
    await page.keyboard.press("Control+k");
    await expect(input).toBeFocused();
    await page.keyboard.type("lighthouse");
    await expect(options.first()).toContainText("lighthouse");
    await expect(options.first()).toHaveAttribute("data-kind", "text");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/guide\/install\.md#setup-1$/);
    await expect(page.locator("#setup-1")).toBeInViewport();

    // A click opens too.
    await page.keyboard.press("Control+k");
    await expect(input).toBeFocused();
    await page.keyboard.type("rollout");
    await options.first().click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/plan\.md#rollout/);

    // No match says so.
    await page.keyboard.press("Control+k");
    await expect(input).toBeFocused();
    await page.keyboard.type("qqqxyz");
    await expect(page.getByTestId("search-empty")).toHaveText("No results for “qqqxyz”");
    await page.keyboard.press("Escape");

    // Narrow width: the header still shows Live and the toggle, and the field opens the palette.
    await page.setViewportSize({ width: 600, height: 700 });
    await expect(page.locator("[data-testid=live]")).toBeVisible();
    await expect(page.locator("[data-testid=theme-toggle]")).toBeVisible();
    await page.locator("[data-testid=search-field]").click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");

    expect(snapshot(fixture)).toBe(before);
  } finally {
    child.kill("SIGTERM");
  }
});
