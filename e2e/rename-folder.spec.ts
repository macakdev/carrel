import { type ChildProcess, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

const cli = join(import.meta.dirname, "..", "dist", "cli", "main.js");
const shots = join(import.meta.dirname, "screenshots");

function folder(work: string, path: string, title: string): string {
  const dir = join(work, path);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "README.md"), `# ${title}\n\nText.\n`);
  return dir;
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.on("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address() as { port: number };
      s.close(() => resolve(port));
    });
  });
}

async function serve(work: string, folders: string[], port: number, run: string) {
  const log = join(work, `${run}.log`);
  const child: ChildProcess = spawn("node", [cli, ...folders, "--port", String(port)], {
    env: { ...process.env, CARREL_OPENER: `log:${log}`, CARREL_STATE_DIR: join(work, "state") },
    stdio: "ignore",
  });
  await expect
    .poll(() => {
      try {
        return readFileSync(log, "utf8").trim();
      } catch {
        return "";
      }
    })
    .toContain(`:${port}/`);
  return () =>
    new Promise<void>((done) => {
      child.once("exit", () => done());
      child.kill("SIGTERM");
    });
}

test("rename a folder: save, cancel, reset, reload, restart, same-named folders", async ({
  page,
}) => {
  const work = mkdtempSync(join(tmpdir(), "carrel-e2e-rename-"));
  const one = folder(work, "x/docs", "One");
  const two = folder(work, "y/docs", "Two");
  const port = await freePort();
  const url = `http://127.0.0.1:${port}/`;
  let stop = await serve(work, [one, two], port, "first");
  const button = page.locator("button.folder-button");
  const row = (id: string) => page.locator(`[data-folder="${id}"]`);
  const field = page.locator(".folder-input");
  try {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(url);
    await expect(page).toHaveTitle("One · docs");

    // Mouse: rename, Enter saves; button, title, initials follow, the path and the URL stay
    await button.click();
    const path = await row("docs").locator(".folder-path").textContent();
    await row("docs").getByRole("button", { name: "Rename docs" }).click();
    await expect(field).toBeFocused();
    await expect(field).toHaveValue("docs");
    await field.fill("Product line");
    await page.screenshot({ path: join(shots, "rename-folder-field.png") });
    await field.press("Enter");
    await expect(row("docs").locator(".folder-title")).toHaveText("Product line");
    await expect(row("docs").locator(".folder-tile")).toHaveText("PL");
    await expect(row("docs").locator(".folder-path")).toHaveText(path ?? "");
    await expect(row("docs-2").locator(".folder-title")).toHaveText("docs");
    await expect(button).toHaveText(/Product line/);
    await expect(page).toHaveTitle("One · Product line");
    expect(new URL(page.url()).pathname).toBe("/docs/README.md");
    await page.screenshot({ path: join(shots, "rename-folder-1280.png") });

    // Escape cancels and leaves the dropdown open
    await row("docs").locator(".folder-action").first().click();
    await field.fill("Nope");
    await field.press("Escape");
    await expect(field).toHaveCount(0);
    await expect(row("docs").locator(".folder-title")).toHaveText("Product line");

    // Leaving the field saves
    await row("docs-2").locator(".folder-action").first().click();
    await field.fill("Second");
    await page.locator("article h1").click();
    await expect(page.locator(".folder-menu")).toHaveCount(0);
    await button.click();
    await expect(row("docs-2").locator(".folder-title")).toHaveText("Second");
    await page.keyboard.press("Escape");
    await expect(page.locator(".folder-menu")).toHaveCount(0);
    await expect(button).toBeFocused();

    await page.reload();
    await expect(page).toHaveTitle("One · Product line");

    // Restart on the same port, the folders in the other order: names follow the real path
    await stop();
    stop = await serve(work, [two, one], port, "second");
    await page.goto(`${url}docs/README.md`);
    await expect(page).toHaveTitle("Two · Second");
    await button.click();
    await expect(row("docs-2").locator(".folder-title")).toHaveText("Product line");

    // An empty name brings the folder's own name back
    await row("docs").locator(".folder-action").first().click();
    await field.fill("");
    await field.press("Enter");
    await expect(row("docs").locator(".folder-title")).toHaveText("docs");
    await expect(page).toHaveTitle("Two · docs");

    await page.setViewportSize({ width: 799, height: 720 });
    const box = await page.locator(".folder-menu").boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= 799).toBe(true);
    await page.screenshot({ path: join(shots, "rename-folder-799.png") });

    expect(readdirSync(one)).toEqual(["README.md"]);
  } finally {
    await stop();
  }
});

test("one folder, keyboard only", async ({ page }) => {
  const work = mkdtempSync(join(tmpdir(), "carrel-e2e-rename-one-"));
  const port = await freePort();
  const stop = await serve(work, [folder(work, "notes", "Notes")], port, "one");
  const button = page.locator("button.folder-button");
  try {
    await page.goto(`http://127.0.0.1:${port}/`);
    await expect(page).toHaveTitle("Notes · notes");
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".folder-option")).toHaveCount(1);
    await page.keyboard.press("Tab");
    await expect(page.locator("button.folder-choose")).toBeFocused();
    await page.keyboard.press("Tab");
    const rename = page.getByRole("button", { name: /^Rename/ });
    await expect(rename).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator(".folder-input")).toBeFocused();
    await page.keyboard.type("Lab notes");
    await page.keyboard.press("Enter");
    await expect(rename).toBeFocused();
    await expect(page).toHaveTitle("Notes · Lab notes");
    await page.getByTestId("theme-toggle").evaluate((e) => (e as HTMLElement).click());
    await page.screenshot({ path: join(shots, "rename-folder-dark.png") });
  } finally {
    await stop();
  }
});
