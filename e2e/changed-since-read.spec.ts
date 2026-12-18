import { type ChildProcess, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

const cli = join(import.meta.dirname, "..", "dist", "cli", "main.js");
const shots = join(import.meta.dirname, "screenshots");

const DECISIONS = [
  "# Decisions",
  "### AD-29 Changed since last read",
  "Keeping a modification time per doc is enough for a mark.",
  "### AD-31 More Shiki languages",
  "Proposed in BA-02; lazy chunks keep the first paint unchanged.",
  "### AD-40 Old switcher",
  "A switcher between running servers was the default.",
  "### AD-41 Tail",
  "The last block stays as it was.",
]
  .join("\n\n")
  .concat("\n");

/** The same doc after an agent: one block changed, one added, one removed. */
const DECISIONS_EDITED = [
  "# Decisions",
  "### AD-29 Changed since last read",
  "Keeping the last-seen text in the browser gives a block highlight without git.",
  "### AD-30 Several folders in one server",
  "The multi-root version over a switcher between servers.",
  "### AD-31 More Shiki languages",
  "Proposed in BA-02; lazy chunks keep the first paint unchanged.",
  "### AD-40 Old switcher",
  "### AD-41 Tail",
  "The last block stays as it was.",
]
  .join("\n\n")
  .concat("\n");

function folder(work: string, name: string, files: Record<string, string>): string {
  const dir = join(work, name);
  mkdirSync(dir, { recursive: true });
  for (const [f, text] of Object.entries(files)) writeFileSync(join(dir, f), text);
  return dir;
}

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.listen(0, "127.0.0.1", () => {
      const port = (s.address() as { port: number }).port;
      s.close(() => resolve(port));
    });
    s.on("error", reject);
  });
}

async function firstLine(log: string): Promise<string> {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    try {
      const got = readFileSync(log, "utf8").trim().split("\n").filter(Boolean);
      if (got[0]) return got[0];
    } catch {
      // not written yet
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error("the opener log never got a line");
}

/** Starts `carrel` on a port and waits until it announced its URL. */
async function serve(
  work: string,
  folders: string[],
  port: number,
  tag: string,
): Promise<{ url: string; stop: () => Promise<void> }> {
  const log = join(work, `opener-${tag}.log`);
  const server: ChildProcess = spawn("node", [cli, ...folders, "--port", String(port)], {
    env: { ...process.env, CARREL_OPENER: `log:${log}`, CARREL_STATE_DIR: join(work, "state") },
    stdio: "ignore",
  });
  const url = await firstLine(log);
  return {
    url,
    stop: () =>
      new Promise((resolve) => {
        server.once("exit", () => resolve());
        server.kill("SIGTERM");
      }),
  };
}

const dot = (page: import("@playwright/test").Page, name: string) =>
  page.locator(`nav a:has-text("${name}") [aria-label="changed since you last read it"]`);

test("changed docs are marked, opening shows the blocks that differ, two roots keep separate histories", async ({
  page,
}) => {
  const work = mkdtempSync(join(tmpdir(), "carrel-e2e-changed-"));
  const one = folder(work, "first", {
    "a.md": DECISIONS,
    "b.md": "# Plan\n\nThe plan.\n",
    "c.md": "# Never opened\n\nNobody read this.\n",
  });
  const two = folder(work, "second", {
    "a.md": "# Second\n\nThe other folder's a.md.\n\nAnother paragraph.\n",
    "b.md": "# Plan two\n\nThe other plan.\n",
  });
  const port = await freePort();
  await page.setViewportSize({ width: 1280, height: 800 });

  let srv = await serve(work, [one], port, "one");
  try {
    // First visit: nothing is marked, whatever the files' times
    await page.goto(`${srv.url}a.md`);
    await expect(page.locator("article h1")).toHaveText("Decisions");
    await expect(page.locator('nav [aria-label="changed since you last read it"]')).toHaveCount(0);
    await expect(page.getByTestId("changed-bar")).toHaveCount(0);
    await page.getByRole("link", { name: "b.md" }).click();
    await expect(page.locator("article h1")).toHaveText("Plan");
    await page.evaluate(() => {
      (window as unknown as { kept: boolean }).kept = true;
    });

    // An agent edits a.md while the reader is on b.md: the mark appears without a reload
    await new Promise((r) => setTimeout(r, 50));
    writeFileSync(join(one, "a.md"), DECISIONS_EDITED);
    await expect(dot(page, "a.md")).toHaveCount(1);
    await expect(dot(page, "b.md")).toHaveCount(0);
    await expect(dot(page, "c.md")).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { kept?: boolean }).kept)).toBe(true);
    await page.screenshot({ path: join(shots, "changed-since-read-tree.png") });

    // Opening it: summary bar, tinted blocks, the earlier text behind "Before"
    await page.getByRole("link", { name: "a.md" }).click();
    const bar = page.getByTestId("changed-bar");
    await expect(bar).toContainText("4 changes since you read it");
    await expect(bar).toContainText("2 added");
    await expect(bar).toContainText("1 changed");
    await expect(bar).toContainText("1 removed");
    await expect(page.locator('article [data-change="added"]')).toHaveCount(2);
    await expect(page.locator('article [data-change="changed"]')).toHaveCount(1);
    await expect(page.locator('article [data-change="removed"]')).toHaveCount(1);
    await expect(page.locator("article .cs-removed")).toContainText("A switcher between running");
    await expect(page.locator("article details.cs-before")).toContainText(
      "Keeping a modification time per doc",
    );
    // The mark clears on open
    await expect(dot(page, "a.md")).toHaveCount(0);
    await page.locator("article h1").scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(shots, "changed-since-read-doc.png") });

    // Next change moves to the tinted blocks and wraps
    const next = page.getByRole("button", { name: /Next change/ });
    await next.click();
    await next.click();
    await next.click();
    await next.click();

    // Away and back, then a reload: the highlights stay until "Mark as read"; the dot stays cleared
    await page.getByRole("link", { name: "b.md" }).click();
    await expect(page.locator("article h1")).toHaveText("Plan");
    await expect(page.getByTestId("changed-bar")).toHaveCount(0);
    await page.getByRole("link", { name: "a.md" }).click();
    await expect(page.getByTestId("changed-bar")).toContainText("4 changes since you read it");
    await expect(page.locator("article [data-change]")).not.toHaveCount(0);
    await expect(dot(page, "a.md")).toHaveCount(0);
    await page.reload();
    await expect(page.getByTestId("changed-bar")).toContainText("4 changes since you read it");
    await expect(page.locator('article [data-change="added"]')).toHaveCount(2);
    await expect(dot(page, "a.md")).toHaveCount(0);

    // Mark as read dismisses the bar and the tints
    await page.getByRole("button", { name: "Mark as read" }).click();
    await expect(bar).toHaveCount(0);
    await expect(page.locator("article [data-change]")).toHaveCount(0);

    // A reload of the page: the doc was read, nothing to show
    await page.reload();
    await expect(page.locator("article h1")).toHaveText("Decisions");
    await expect(page.getByTestId("changed-bar")).toHaveCount(0);
    await expect(page.locator('nav [aria-label="changed since you last read it"]')).toHaveCount(0);
  } finally {
    await srv.stop();
  }

  // The same port, another folder: a separate history, nothing marked, its own a.md is a first visit
  srv = await serve(work, [two], port, "two");
  try {
    await page.goto(`${srv.url}a.md`);
    await expect(page.locator("article h1")).toHaveText("Second");
    await expect(page.locator('nav [aria-label="changed since you last read it"]')).toHaveCount(0);
    await expect(page.getByTestId("changed-bar")).toHaveCount(0);
    await new Promise((r) => setTimeout(r, 50));
    writeFileSync(join(two, "a.md"), "# Second\n\nThe other folder's a.md, edited.\n");
    await page.getByRole("link", { name: "b.md" }).click();
    await expect(page.locator("article h1")).toHaveText("Plan two");
    // A reload fetches the tree afresh: the mark must not depend on the file watcher having
    // been ready when the file was written (it was not on a slow macOS runner).
    await page.reload();
    await expect(page.locator("article h1")).toHaveText("Plan two");
    await expect(dot(page, "a.md")).toHaveCount(1);
  } finally {
    await srv.stop();
  }

  // Back to the first folder: its history is still there and holds nothing from the second
  srv = await serve(work, [one], port, "one-again");
  try {
    await page.goto(`${srv.url}a.md`);
    await expect(page.locator("article h1")).toHaveText("Decisions");
    await expect(page.getByTestId("changed-bar")).toHaveCount(0);
    await expect(page.locator('nav [aria-label="changed since you last read it"]')).toHaveCount(0);
    await new Promise((r) => setTimeout(r, 50));
    writeFileSync(join(one, "b.md"), "# Plan\n\nThe plan, changed after the restart.\n");
    await expect(dot(page, "b.md")).toHaveCount(1);
  } finally {
    await srv.stop();
  }
});

test("the folder dropdown shows each folder's changed count", async ({ page }) => {
  const work = mkdtempSync(join(tmpdir(), "carrel-e2e-changed-dd-"));
  const alpha = folder(work, "alpha", { "a.md": "# Alpha\n\nOne.\n", "b.md": "# B\n\nTwo.\n" });
  const beta = folder(work, "beta", { "a.md": "# Beta\n\nOne.\n" });
  const port = await freePort();
  const srv = await serve(work, [alpha, beta], port, "dd");
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${srv.url}alpha/a.md`);
    await expect(page.locator("article h1")).toHaveText("Alpha");
    await page.getByRole("link", { name: "b.md" }).click();
    await expect(page.locator("article h1")).toHaveText("B");
    await new Promise((r) => setTimeout(r, 50));
    writeFileSync(join(alpha, "a.md"), "# Alpha\n\nOne, edited.\n");
    await expect(dot(page, "a.md")).toHaveCount(1);
    await page.locator("button.folder-button").click();
    const alphaRow = page.locator('[data-folder="alpha"]');
    await expect(alphaRow.getByTestId("folder-count")).toHaveText("1");
    await expect(page.locator('[data-folder="beta"]').getByTestId("folder-count")).toHaveCount(0);
  } finally {
    await srv.stop();
  }
});

test("a collapsed folder is marked while a document inside it is changed", async ({ page }) => {
  const work = mkdtempSync(join(tmpdir(), "carrel-e2e-changed-dir-"));
  const root = folder(work, "docs", { "top.md": "# Top\n\nTop.\n" });
  mkdirSync(join(root, "guides", "deep"), { recursive: true });
  writeFileSync(join(root, "guides", "deep", "inner.md"), "# Inner\n\nInner.\n");
  const port = await freePort();
  const srv = await serve(work, [root], port, "dir");
  const folderDot = (name: string) =>
    page.locator(
      `nav [role="treeitem"][data-path="${name}"] > .row [aria-label="a document inside changed since you last read it"]`,
    );
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${srv.url}guides/deep/inner.md`);
    await expect(page.locator("article h1")).toHaveText("Inner");
    await page.getByRole("link", { name: "top.md" }).click();
    await expect(page.locator("article h1")).toHaveText("Top");
    // Collapse the folders that hold the document the reader opened earlier
    await page.locator('nav [data-path="guides"] > .row').click();
    await expect(page.locator('nav [data-path="guides/deep"]')).toHaveCount(0);
    await expect(folderDot("guides")).toHaveCount(0);

    await new Promise((r) => setTimeout(r, 50));
    writeFileSync(join(root, "guides", "deep", "inner.md"), "# Inner\n\nInner, edited.\n");
    await expect(folderDot("guides")).toHaveCount(1);
    await page.screenshot({ path: join(shots, "changed-folder-dot-collapsed.png") });

    // Expanded, the folder row drops its hint and the file row carries the dot
    await page.locator('nav [data-path="guides"] > .row').click();
    await expect(folderDot("guides")).toHaveCount(0);
    // guides/deep stayed expanded inside the collapsed folder, so the file row is there again
    await expect(dot(page, "inner.md")).toHaveCount(1);
    await page.screenshot({ path: join(shots, "changed-folder-dot.png") });
  } finally {
    await srv.stop();
  }
});
