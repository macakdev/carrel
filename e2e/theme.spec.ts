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

test("light by default, a toggle switches and keeps the theme without a flash", async ({
  page,
}) => {
  const log = join(mkdtempSync(join(tmpdir(), "carrel-theme-")), "opener.log");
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
    const html = page.locator("html");
    const toggle = page.getByRole("button", { name: "Dark theme" });
    const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

    // A dark system preference does not make the first visit dark.
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(`${url}/`);
    await expect(html).toHaveAttribute("data-theme", "light");
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("main > article")).toBeVisible();
    await page.screenshot({ path: join(shots, "theme-light.png") });

    await toggle.click();
    await expect(html).toHaveAttribute("data-theme", "dark");
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    const darkBg = await bg();
    expect(darkBg).not.toBe("rgb(255, 255, 255)");
    await page.screenshot({ path: join(shots, "theme-dark.png") });

    // Outline links keep their quiet colour in dark; a global link rule must not repaint them.
    const outlineColor = await page
      .locator(".outline a:not([aria-current])")
      .first()
      .evaluate((el) => getComputedStyle(el).color);
    const quiet = await page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.color = "var(--text-2)";
      document.body.append(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    });
    expect(outlineColor).toBe(quiet);

    // The stored choice is applied before the first paint: the attribute is already
    // dark when DOMContentLoaded fires, before the module script runs.
    await page.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => {
        (window as unknown as { __early: string }).__early =
          document.documentElement.dataset.theme ?? "";
      });
    });
    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "dark");
    expect(await page.evaluate(() => (window as unknown as { __early: string }).__early)).toBe(
      "dark",
    );
    expect(await bg()).toBe(darkBg);

    // Narrow overlay and the disconnected banner follow the theme.
    await page.setViewportSize({ width: 600, height: 700 });
    await expect(toggle).toBeVisible();
    await page.getByRole("button", { name: "Files" }).click();
    const nav = page.getByRole("navigation", { name: /^Files in/ });
    await expect(nav).toBeVisible();
    const navBg = await nav.evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(navBg).not.toBe("rgb(250, 250, 248)");

    await toggle.click();
    await expect(html).toHaveAttribute("data-theme", "light");
    expect(await page.evaluate(() => localStorage.getItem("carrel-theme"))).toBe("light");
    expect(snapshot(fixture)).toBe(before);
  } finally {
    child.kill("SIGTERM");
  }
});
