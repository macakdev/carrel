import { type ChildProcess, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { snapshot } from "./fixture.js";

const fixtures = join(import.meta.dirname, "fixtures");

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

async function serve(folder: string): Promise<{ url: string; stop: () => void }> {
  const log = join(mkdtempSync(join(tmpdir(), "carrel-linked-")), "opener.log");
  const child: ChildProcess = spawn(
    "node",
    [join(import.meta.dirname, "..", "dist", "cli", "main.js"), folder, "--port", "0"],
    {
      env: { ...process.env, CARREL_OPENER: `log:${log}`, CARREL_STATE_DIR: `${log}.state` },
      stdio: "ignore",
    },
  );
  const url = (await waitForUrl(log)).replace(/\/$/, "");
  return { url, stop: () => child.kill() };
}

test("B linked from A1 and A2 shows both with context, an unlinked doc says so", async ({
  page,
}) => {
  const folder = join(fixtures, "linked");
  const before = snapshot(folder);
  const { url, stop } = await serve(folder);
  try {
    await page.setViewportSize({ width: 1280, height: 700 });
    await page.goto(`${url}/b.md`);
    const section = page.getByTestId("linked-from");
    await expect(section.getByRole("heading", { name: "Linked from 2 docs" })).toBeVisible();
    // Collapsed by default; the heading row opens it.
    await expect(section.getByRole("link").first()).toBeHidden();
    await section.getByRole("heading", { name: "Linked from 2 docs" }).click();
    const entries = section.getByRole("link");
    await expect(entries).toHaveCount(2);
    await expect(entries.nth(0)).toContainText("Doc A1");
    await expect(entries.nth(0)).toContainText("a1.md");
    await expect(entries.nth(0)).toContainText(
      "The first note says that the details live in Doc B and nowhere else.",
    );
    await expect(entries.nth(0).locator("strong")).toHaveText("Doc B");
    await expect(entries.nth(1)).toContainText("Doc A2");
    await expect(entries.nth(1).locator("strong")).toHaveText("the B document");

    // The section is the last thing in the reading column, after the document.
    const article = await page.getByTestId("doc").boundingBox();
    const box = await section.boundingBox();
    expect((box?.y ?? 0) >= (article?.y ?? 0) + (article?.height ?? 0)).toBe(true);

    mkdirSync(join(import.meta.dirname, "screenshots"), { recursive: true });
    await page.screenshot({ path: join(import.meta.dirname, "screenshots", "linked-from.png") });

    // A click opens the linking document in place.
    await page.evaluate(() => {
      (window as unknown as { marker: string }).marker = "alive";
    });
    await entries.nth(0).click();
    await expect(page.getByRole("heading", { name: "Doc A1", level: 1 })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/linked/a1.md");
    expect(await page.evaluate(() => (window as unknown as { marker?: string }).marker)).toBe(
      "alive",
    );
    await expect(page.getByTestId("linked-from")).toContainText("No other doc links here");

    await page.goto(`${url}/lonely.md`);
    await expect(page.getByTestId("linked-from")).toHaveText("No other doc links here");
  } finally {
    stop();
  }
  expect(snapshot(folder)).toBe(before);
});

test("the document is visible before the Linked-from list arrives", async ({ page }) => {
  const { url, stop } = await serve(join(fixtures, "linked"));
  try {
    let release: () => void = () => {};
    const held = new Promise<void>((r) => {
      release = r;
    });
    await page.route("**/api/*/doc?*linked=only*", async (route) => {
      await held;
      await route.continue();
    });
    await page.goto(`${url}/b.md`);
    await expect(page.getByRole("heading", { name: "Doc B", level: 1 })).toBeVisible();
    await expect(page.getByTestId("linked-from")).toHaveCount(0);
    release();
    await expect(page.getByTestId("linked-from")).toContainText("Linked from 2 docs");
  } finally {
    stop();
  }
});

test("markup in a linking document stays text and nothing runs", async ({ page }) => {
  const { url, stop } = await serve(join(fixtures, "linked"));
  try {
    await page.goto(`${url}/target.md`);
    const section = page.getByTestId("linked-from");
    await expect(section).toContainText('<img src=x onerror="window.pwned=1">');
    await expect(section.locator("img, script")).toHaveCount(0);
    expect(await page.evaluate(() => "pwned" in window)).toBe(false);
  } finally {
    stop();
  }
});

test("at least 10 documents of a product folder have an entry from a doc other than the map", async ({
  request,
}) => {
  const folder = join(fixtures, "sample-product");
  const before = snapshot(folder);
  const { url, stop } = await serve(folder);
  try {
    const tree = (await (await request.get(`${url}/api/sample-product/tree`)).json()) as {
      paths: string[];
    };
    let withEntry = 0;
    for (const p of tree.paths) {
      const res = await request.get(
        `${url}/api/sample-product/doc?path=${encodeURIComponent(p)}&linked=only`,
      );
      const body = (await res.json()) as { linkedFrom: { path: string }[] };
      if (body.linkedFrom.some((e) => e.path !== "00-Map.md")) withEntry++;
    }
    expect(withEntry).toBeGreaterThanOrEqual(10);
  } finally {
    stop();
  }
  expect(snapshot(folder)).toBe(before);
});
