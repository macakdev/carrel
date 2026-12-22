import { type ChildProcess, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { snapshot } from "./fixture.js";

const fixture = join(import.meta.dirname, "fixtures", "reader");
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

async function serve(): Promise<{ url: string; stop: () => void }> {
  const log = join(mkdtempSync(join(tmpdir(), "carrel-reader-")), "opener.log");
  const child: ChildProcess = spawn(
    "node",
    [join(import.meta.dirname, "..", "dist", "cli", "main.js"), fixture, "--port", "0"],
    {
      env: { ...process.env, CARREL_OPENER: `log:${log}`, CARREL_STATE_DIR: `${log}.state` },
      stdio: "ignore",
    },
  );
  return { url: await waitForUrl(log), stop: () => child.kill("SIGTERM") };
}

async function open(page: Page, url: string, theme: "light" | "dark"): Promise<void> {
  await page.addInitScript((t) => localStorage.setItem("carrel-theme", t), theme);
  await page.goto(url);
  await expect(page.locator("article h1")).toHaveText("Reader polish");
  await expect(page.locator("figure.diagram svg")).toBeVisible();
  await expect(page.getByTestId("linked-from")).toBeVisible();
}

/** Waits until the drawn diagram has the palette's surface colour (a theme change redraws it). */
async function waitForPalette(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const probe = document.createElement("i");
        probe.style.color = getComputedStyle(document.documentElement)
          .getPropertyValue("--surface")
          .trim();
        document.body.append(probe);
        const surface = getComputedStyle(probe).color;
        probe.remove();
        const node = document.querySelector("figure.diagram .node rect, figure.diagram .node path");
        return node ? getComputedStyle(node).fill === surface : false;
      }),
    )
    .toBe(true);
}

function save(page: Page, name: string) {
  mkdirSync(shots, { recursive: true });
  return page.screenshot({ path: join(shots, name) });
}

test("1280 px: three zones, folder button, meta line, counts, tab title", async ({ page }) => {
  const before = snapshot(fixture);
  const { url, stop } = await serve();
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, url, "light");

    // header: the folder as a button; it opens the dropdown with one folder too
    const folder = page.locator("header .folder-button");
    await expect(folder).toBeVisible();
    await expect(folder).toContainText("reader");
    await expect(folder).toBeEnabled();
    await expect(folder).toHaveAttribute("aria-label", "Folder: reader");

    // three zones
    for (const zone of ["nav", "main", "aside"]) {
      await expect(page.locator(`.shell > ${zone}`)).toBeVisible();
    }

    // tree: icons on folders and files, an empty changed-dot slot on files
    await expect(page.locator("nav .twisty")).toHaveCount(0);
    expect(await page.locator("nav svg.row-icon").count()).toBeGreaterThanOrEqual(2);
    const slots = page.locator("nav a.row .changed-slot");
    expect(await slots.count()).toBeGreaterThanOrEqual(1);
    expect(await slots.first().evaluate((e) => e.textContent)).toBe("");

    // meta line above the title, the title directly under it
    const meta = page.getByTestId("doc-meta");
    await expect(meta).toContainText("README.md");
    // The fixture's age depends on when it was checked out; test/age.test.ts pins each bucket
    await expect(meta).toContainText(
      /updated (just now|\d+ (min|hours?|days?|months?|years?) ago)/,
    );
    await expect(meta).toContainText(/\d+ words/);
    const m = await meta.boundingBox();
    const h1 = await page.locator("article h1").boundingBox();
    if (!m || !h1) throw new Error("no boxes");
    expect(m.y + m.height).toBeLessThanOrEqual(h1.y);
    expect(h1.y - (m.y + m.height)).toBeLessThan(40);

    // outline counts: two docs link here, the document links out to two targets
    const counts = page.getByTestId("outline-counts");
    await expect(counts).toContainText("Linked from 2");
    await expect(counts).toContainText("Links out 2");

    // tab title: "<doc title> · <folder>", and it follows navigation
    await expect(page).toHaveTitle("Reader polish · reader");
    await page.locator("nav .row.dir", { hasText: "guides" }).click();
    await page.locator('nav a.row[href="/reader/guides/setup.md"]').click();
    await expect(page.locator("article h1")).toHaveText("Setup guide");
    await expect(page).toHaveTitle("Setup guide · reader");

    await page.goBack();
    await expect(page).toHaveTitle("Reader polish · reader");
    await save(page, "reader-polish-1280.png");

    // dark variant
    await page.getByTestId("theme-toggle").click();
    await waitForPalette(page);
    await save(page, "reader-polish-1280-dark.png");
  } finally {
    stop();
  }
  expect(snapshot(fixture)).toBe(before);
});

test("799 px: the outline is an overlay and carries the counts", async ({ page }) => {
  const { url, stop } = await serve();
  try {
    await page.setViewportSize({ width: 799, height: 900 });
    await open(page, url, "light");
    await expect(page.locator(".shell > aside")).toBeHidden();
    await expect(page.locator("header .folder-button")).toBeVisible();
    await expect(page.getByTestId("doc-meta")).toBeVisible();
    await save(page, "reader-polish-799.png");

    await page.locator("#panel-button-outline").click();
    await expect(page.locator(".shell > aside")).toBeVisible();
    await expect(page.getByTestId("outline-counts")).toContainText("Linked from 2");
    await save(page, "reader-polish-799-outline.png");

    await page.keyboard.press("Escape");
    await page.getByTestId("theme-toggle").click();
    await waitForPalette(page);
    await save(page, "reader-polish-799-dark.png");
  } finally {
    stop();
  }
});

for (const theme of ["light", "dark"] as const) {
  test(`Mermaid takes the palette in the ${theme} theme`, async ({ page }) => {
    const { url, stop } = await serve();
    try {
      await page.setViewportSize({ width: 1280, height: 800 });
      await open(page, url, theme);
      const { fill, surface, text } = await page.evaluate(() => {
        const css = getComputedStyle(document.documentElement);
        const probe = document.createElement("i");
        const resolve = (v: string) => {
          probe.style.color = css.getPropertyValue(v).trim();
          document.body.append(probe);
          const c = getComputedStyle(probe).color;
          probe.remove();
          return c;
        };
        const rect = document.querySelector("figure.diagram .node rect, figure.diagram .node path");
        return {
          fill: rect ? getComputedStyle(rect).fill : "",
          surface: resolve("--surface"),
          text: resolve("--text"),
        };
      });
      expect(fill).toBe(surface);
      expect(text).not.toBe("");
      // not Mermaid's default purple
      expect(fill).not.toBe("rgb(236, 236, 255)");
    } finally {
      stop();
    }
  });
}

test("the file tree can be resized by dragging its edge, and the width is remembered", async ({
  page,
}) => {
  const { url, stop } = await serve();
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await open(page, url, "light");
    const nav = page.locator(".shell > nav");
    const handle = page.getByRole("separator", { name: "Resize the file tree" });
    await expect.poll(async () => (await nav.boundingBox())?.width).toBe(280);

    const box = await handle.boundingBox();
    const y = (box?.y ?? 0) + 200;
    await page.mouse.move((box?.x ?? 0) + 3, y);
    await page.mouse.down();
    await page.mouse.move(420, y, { steps: 5 });
    await page.mouse.up();
    await expect.poll(async () => Math.round((await nav.boundingBox())?.width ?? 0)).toBe(420);

    await page.reload();
    await expect.poll(async () => Math.round((await nav.boundingBox())?.width ?? 0)).toBe(420);

    await handle.focus();
    await page.keyboard.press("ArrowLeft");
    await expect.poll(async () => Math.round((await nav.boundingBox())?.width ?? 0)).toBe(404);
    await handle.dblclick();
    await expect.poll(async () => Math.round((await nav.boundingBox())?.width ?? 0)).toBe(280);
  } finally {
    stop();
  }
});
