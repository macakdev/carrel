import { type ChildProcess, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { snapshot } from "./fixture.js";

const fixture = join(import.meta.dirname, "fixtures", "notes");
const other = join(import.meta.dirname, "fixtures", "basic");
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

async function serve(dir: string): Promise<{ url: string; stop: () => void }> {
  const work = mkdtempSync(join(tmpdir(), "carrel-notes-"));
  const log = join(work, "opener.log");
  const child: ChildProcess = spawn(
    "node",
    [join(import.meta.dirname, "..", "dist", "cli", "main.js"), dir, "--port", "0"],
    {
      env: { ...process.env, CARREL_OPENER: `log:${log}`, CARREL_STATE_DIR: join(work, "state") },
      stdio: "ignore",
    },
  );
  return { url: await waitForUrl(log), stop: () => child.kill("SIGTERM") };
}

/** Selects the text of the paragraph that contains `text`, the way a keyboard selection would. */
async function select(page: Page, text: string): Promise<void> {
  await page.evaluate((t) => {
    const p = [...document.querySelectorAll("article p")].find((e) => e.textContent?.includes(t));
    if (!p) throw new Error("no paragraph");
    const r = document.createRange();
    r.selectNodeContents(p);
    const s = getSelection();
    s?.removeAllRanges();
    s?.addRange(r);
  }, text);
}

async function addNote(page: Page, note: string): Promise<void> {
  const dialog = page.getByRole("dialog", { name: "Note for agent" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("textbox").fill(note);
  await page.keyboard.press("Control+Enter");
  await expect(dialog).toBeHidden();
}

test("notes for the agent: selection, tray, prompt, reload, clear, per folder, read-only", async ({
  browser,
}) => {
  const before = snapshot(fixture);
  const { url, stop } = await serve(fixture);
  const second = await serve(other);
  const context = await browser.newContext({
    permissions: ["clipboard-read", "clipboard-write"],
    viewport: { width: 1100, height: 800 },
  });
  const methods: string[] = [];
  context.on("request", (r) => methods.push(r.method()));
  const page = await context.newPage();
  try {
    await page.goto(new URL("/overview.md", url).toString());
    await expect(page.locator("article h1")).toHaveText("Overview");

    // mouse: triple click selects the paragraph and offers the action
    await page.locator("article p", { hasText: "never writes" }).click({ clickCount: 3 });
    const offer = page.getByRole("button", { name: "Note for agent" });
    await expect(offer).toBeVisible();
    await offer.click();
    await addNote(page, "Say this on the first screen.");
    await expect(page.getByRole("region", { name: "Notes for agent" })).toBeVisible();

    // keyboard: a selection plus Alt+N
    await page.goto(new URL("/guide/setup.md", url).toString());
    await expect(page.locator("article h1")).toHaveText("Setup");
    await select(page, "install step");
    await page.keyboard.press("Alt+n");
    await expect(page.getByRole("dialog", { name: "Note for agent" })).toBeVisible();
    await page.getByRole("dialog").getByRole("textbox").fill("Name the Node version.");
    mkdirSync(shots, { recursive: true });
    await page.screenshot({ path: join(shots, "copy-for-agent-popover.png") });
    await page.keyboard.press("Control+Enter");

    const tray = page.getByRole("region", { name: "Notes for agent" });
    await expect(tray.locator("li")).toHaveCount(2);
    await page.screenshot({ path: join(shots, "copy-for-agent.png") });

    // reload keeps them
    await page.reload();
    await expect(tray.locator("li")).toHaveCount(2);

    // one prompt on the clipboard
    await tray.getByRole("button", { name: "Copy prompt" }).click();
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    expect(clip).toContain("## 1. overview.md#limits");
    expect(clip).toContain("> It never writes into the folder it serves.");
    expect(clip).toContain("Say this on the first screen.");
    expect(clip).toContain("## 2. guide/setup.md#install");
    expect(clip).toContain("> Run the install step once per machine.");
    expect(clip).toContain("Name the Node version.");

    // another folder shows none
    const page2 = await context.newPage();
    await page2.goto(new URL("/", second.url).toString());
    await expect(page2.locator("article")).toBeVisible();
    await expect(page2.getByRole("region", { name: "Notes for agent" })).toHaveCount(0);
    await page2.close();

    // Clear removes them, also after a reload
    await tray.getByRole("button", { name: "Clear" }).click();
    await expect(tray).toHaveCount(0);
    await page.reload();
    await expect(page.locator("article h1")).toHaveText("Setup");
    await expect(tray).toHaveCount(0);

    expect(methods.every((m) => m === "GET")).toBe(true);
    expect(snapshot(fixture)).toEqual(before);
  } finally {
    await context.close();
    stop();
    second.stop();
  }
});
