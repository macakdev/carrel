import { type ChildProcess, spawn } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { budget } from "./fixture.js";

const fixtures = join(import.meta.dirname, "fixtures");

/** A copy of a fixture in a temp folder: the only place these tests ever write. */
function tempCopy(name: string): string {
  const dir = mkdtempSync(join(tmpdir(), "carrel-live-"));
  cpSync(join(fixtures, name), dir, { recursive: true });
  return dir;
}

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

interface Served {
  url: string;
  port: number;
  stop: () => Promise<void>;
}

async function serve(folder: string, port = 0): Promise<Served> {
  const log = join(mkdtempSync(join(tmpdir(), "carrel-live-log-")), "opener.log");
  const child: ChildProcess = spawn(
    "node",
    [join(import.meta.dirname, "..", "dist", "cli", "main.js"), folder, "--port", String(port)],
    {
      env: { ...process.env, CARREL_OPENER: `log:${log}`, CARREL_STATE_DIR: `${log}.state` },
      stdio: "ignore",
    },
  );
  const exited = new Promise<void>((done) => child.once("exit", () => done()));
  const url = (await waitForUrl(log)).replace(/\/$/, "");
  return {
    url,
    port: Number(new URL(url).port),
    stop: async () => {
      child.kill();
      await exited;
    },
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function screenshots(): string {
  const dir = join(import.meta.dirname, "screenshots");
  mkdirSync(dir, { recursive: true });
  return dir;
}

function longDoc(edited: string): string {
  const paras = Array.from(
    { length: 60 },
    (_, i) => `Paragraph ${String(i).padStart(2, "0")}: ${i === 30 ? edited : "unchanged text"}.\n`,
  );
  return `# Long\n\n${paras.join("\n")}`;
}

test("an edit updates the open page in under a second and the scroll position stays", async ({
  page,
}) => {
  const folder = tempCopy("basic");
  writeFileSync(join(folder, "long.md"), longDoc("before"));
  const { url, stop } = await serve(folder);
  try {
    await page.setViewportSize({ width: 1280, height: 700 });
    await page.goto(`${url}/long.md`);
    await expect(page.getByText("Paragraph 30: before.")).toBeAttached();
    await page.evaluate(() => window.scrollTo(0, 900));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(900);
    // The first change event may need the watcher to settle; the stream is open once the page is live.
    await expect(page.getByTestId("live")).toHaveAttribute("data-state", "live");

    const started = Date.now();
    writeFileSync(join(folder, "long.md"), longDoc("after!"));
    await page.waitForFunction(() => document.body.textContent?.includes("Paragraph 30: after!."), {
      timeout: budget(1000),
    });
    expect(Date.now() - started).toBeLessThan(budget(1000));
    expect(await page.evaluate(() => window.scrollY)).toBe(900);
  } finally {
    await stop();
  }
});

test("added and removed files reach the tree, and a link added in A3 reaches B", async ({
  page,
}) => {
  const folder = tempCopy("linked");
  const { url, stop } = await serve(folder);
  try {
    await page.setViewportSize({ width: 1280, height: 700 });
    await page.goto(`${url}/b.md`);
    const section = page.getByTestId("linked-from");
    await expect(section.getByRole("heading", { name: "Linked from 2 docs" })).toBeVisible();
    await expect(page.locator('[data-path="a3.md"]')).toHaveCount(0);

    writeFileSync(join(folder, "a3.md"), "# Doc A3\n\nHere is [B](b.md) again.\n");
    await expect(page.locator('[data-path="a3.md"]')).toHaveCount(1);
    await expect(section.getByRole("heading", { name: "Linked from 3 docs" })).toBeVisible();
    await expect(section).toContainText("Doc A3");

    rmSync(join(folder, "a3.md"));
    await expect(page.locator('[data-path="a3.md"]')).toHaveCount(0);
    await expect(section.getByRole("heading", { name: "Linked from 2 docs" })).toBeVisible();
  } finally {
    await stop();
  }
});

test("a stopped server shows the banner and a restarted one brings the page back up to date", async ({
  page,
}) => {
  const folder = tempCopy("basic");
  const first = await serve(folder);
  let second: Served | null = null;
  try {
    await page.setViewportSize({ width: 1280, height: 700 });
    await page.goto(`${first.url}/README.md`);
    await expect(page.getByTestId("live")).toHaveAttribute("data-state", "live");
    await expect(page.getByTestId("disconnected")).toHaveCount(0);

    await first.stop();
    await expect(page.getByTestId("disconnected")).toBeVisible({ timeout: 5000 });
    await expect(page.getByTestId("disconnected")).toContainText("Disconnected");
    await expect(page.getByTestId("doc")).toBeVisible();
    await page.screenshot({ path: join(screenshots(), "live-reload-banner.png") });

    writeFileSync(join(folder, "README.md"), "# Basic\n\nWritten while the server was down.\n");
    second = await serve(folder, first.port);
    expect(second.port).toBe(first.port);
    await expect(page.getByTestId("disconnected")).toHaveCount(0, { timeout: 10_000 });
    await expect(page.getByTestId("doc")).toContainText("Written while the server was down.");
  } finally {
    await first.stop();
    await second?.stop();
  }
});

test("a deleted open file says so with the nearest documents, and a restored one returns", async ({
  page,
}) => {
  const folder = tempCopy("basic");
  mkdirSync(join(folder, "notes"), { recursive: true });
  writeFileSync(join(folder, "notes", "one.md"), "# One\n\nFirst note.\n");
  writeFileSync(join(folder, "notes", "two.md"), "# Two\n\nSecond note.\n");
  const { url, stop } = await serve(folder);
  try {
    await page.setViewportSize({ width: 1280, height: 700 });
    await page.goto(`${url}/notes/one.md`);
    await expect(page.getByRole("heading", { name: "One", level: 1 })).toBeVisible();
    await expect(page.getByTestId("live")).toHaveAttribute("data-state", "live");
    await sleep(100);

    rmSync(join(folder, "notes", "one.md"));
    const gone = page.getByTestId("gone");
    await expect(gone).toContainText("notes/one.md no longer exists");
    await expect(gone.getByRole("link", { name: "notes/two.md" })).toBeVisible();
    await expect(gone.getByRole("link", { name: "notes/one.md" })).toHaveCount(0);
    await page.screenshot({ path: join(screenshots(), "live-reload-gone.png") });

    writeFileSync(join(folder, "notes", "one.md"), "# One\n\nBack again.\n");
    await expect(page.getByTestId("doc")).toContainText("Back again.");
    await expect(page.getByTestId("gone")).toHaveCount(0);

    // The nearest document opens in place.
    rmSync(join(folder, "notes", "one.md"));
    await gone.getByRole("link", { name: "notes/two.md" }).click();
    await expect(page.getByRole("heading", { name: "Two", level: 1 })).toBeVisible();
  } finally {
    await stop();
  }
});
