import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

const cli = join(import.meta.dirname, "..", "dist", "cli", "main.js");
const shots = join(import.meta.dirname, "screenshots");

function folder(work: string, name: string): string {
  const dir = join(work, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "README.md"), `# Home of ${name}\n\nText.\n`);
  return dir;
}

async function start(work: string, folders: string[]) {
  const log = join(work, "opener.log");
  const env = {
    ...process.env,
    CARREL_OPENER: `log:${log}`,
    CARREL_STATE_DIR: join(work, "state"),
  };
  const child: ChildProcess = spawn("node", [cli, ...folders, "--port", "0"], {
    env,
    stdio: "ignore",
  });
  const exited = new Promise<number | null>((done) => child.once("exit", (code) => done(code)));
  const read = () => (existsSync(log) ? (readFileSync(log, "utf8").split("\n")[0] ?? "") : "");
  await expect.poll(read).toContain("http");
  return { child, env, exited, url: read() };
}

test("remove folders from the dropdown, in every tab, and add one back", async ({
  page,
  context,
}) => {
  const work = mkdtempSync(join(tmpdir(), "carrel-e2e-remove-"));
  const [alpha, beta, gamma] = ["alpha", "beta", "gamma"].map((n) => folder(work, n)) as [
    string,
    string,
    string,
  ];
  const { child, env, url } = await start(work, [alpha, beta, gamma]);
  const row = (id: string) => page.locator(`[data-folder="${id}"]`);
  try {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(`${url}alpha/README.md`);
    await expect(page.locator("article h1")).toHaveText("Home of alpha");
    const other = await context.newPage();
    await other.goto(`${url}beta/README.md`);
    await expect(other.locator("article h1")).toHaveText("Home of beta");

    // Another folder: the row goes, this page stays, the tab that reads it moves on
    await page.locator("button.folder-button").click();
    await expect(page.locator(".folder-option")).toHaveCount(3);
    await page.screenshot({ path: join(shots, "stop-from-web-1280.png") });
    const cross = row("beta").getByRole("button", { name: "Remove beta from Carrel" });
    const dialog = page.locator(".folder-dialog");
    const yes = dialog.getByRole("button", { name: "Remove" });

    // It asks first: Cancel, Escape and a click beside the dialog change nothing
    for (const leave of [
      () => dialog.getByRole("button", { name: "Cancel" }).click(),
      () => page.keyboard.press("Escape"),
      () => page.mouse.click(1200, 700),
    ]) {
      await cross.click();
      await expect(dialog).toContainText("Remove “beta” from Carrel?");
      await expect(yes).toBeFocused();
      await leave();
      await expect(dialog).toHaveCount(0);
      await expect(page.locator(".folder-option")).toHaveCount(3);
      await expect(cross).toBeFocused();
    }
    await cross.click();
    await expect(yes).toBeFocused();
    await page.screenshot({ path: join(shots, "remove-confirm.png") });
    await page.keyboard.press("Enter");
    await expect(row("beta")).toHaveCount(0);
    await expect(page.locator(".folder-menu")).toBeVisible();
    await expect(page.locator("article h1")).toHaveText("Home of alpha");
    await expect(other.locator("article h1")).toHaveText("Home of alpha");
    expect(new URL(other.url()).pathname).toBe("/alpha/README.md");
    expect((await page.request.get(`${url}api/beta/tree`)).status()).toBe(404);
    expect(readFileSync(join(beta, "README.md"), "utf8")).toContain("Home of beta");

    // The folder being read: the page moves to another one; the last one has no control
    await row("alpha").getByRole("button", { name: "Remove alpha from Carrel" }).click();
    await yes.click();
    await expect(page.locator("article h1")).toHaveText("Home of gamma");
    await expect(page.locator(".folder-option")).toHaveCount(1);
    await expect(page.getByRole("button", { name: /^Remove/ })).toHaveCount(0);

    // A removed folder comes back from the terminal
    const back = spawnSync("node", [cli, beta], { env, encoding: "utf8" });
    expect(back.stdout).toContain("added beta");
    await expect(row("beta")).toHaveCount(1);
    await row("beta").locator(".folder-choose").click();
    await expect(page.locator("article h1")).toHaveText("Home of beta");
  } finally {
    child.kill("SIGTERM");
  }
});

test("Stop Carrel asks once, ends the process and says so in every tab", async ({
  page,
  context,
}) => {
  const work = mkdtempSync(join(tmpdir(), "carrel-e2e-stop-"));
  const { child, exited, url } = await start(work, [folder(work, "alpha")]);
  const command = /run carrel \S*alpha in a terminal/;
  const lock = join(work, "state", "server.json");
  try {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(url);
    await expect(page.locator("article h1")).toHaveText("Home of alpha");
    await expect(page.getByTestId("live")).toHaveText("Live");
    const other = await context.newPage();
    await other.goto(url);
    await expect(other.getByTestId("live")).toHaveText("Live");
    expect(existsSync(lock)).toBe(true);

    // Cancel keeps it running
    await page.locator("button.folder-button").click();
    await page.getByRole("button", { name: "Stop Carrel" }).click();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("button", { name: "Stop Carrel" })).toBeVisible();
    expect(child.exitCode).toBeNull();

    // Keyboard: the confirmation has the focus
    await page.getByRole("button", { name: "Stop Carrel" }).press("Enter");
    const confirm = page.getByRole("button", { name: "Stop", exact: true });
    await expect(confirm).toBeFocused();
    await page.screenshot({ path: join(shots, "stop-from-web-confirm.png") });
    await page.keyboard.press("Enter");

    expect(await exited).toBe(0);
    expect(existsSync(lock)).toBe(false);
    for (const p of [page, other]) {
      await expect(p.getByTestId("stopped")).toContainText("Carrel was stopped");
      await expect(p.getByTestId("stopped")).toContainText(command);
      await expect(p.getByTestId("live")).toHaveText("Stopped");
      await expect(p.getByTestId("disconnected")).toHaveCount(0);
      await expect(p.locator("article h1")).toHaveText("Home of alpha");
    }
    await expect(page.locator(".folder-menu")).toHaveCount(0);
    // It stays "stopped" through the browser's own reconnect attempts
    await page.waitForTimeout(2500);
    await expect(page.getByTestId("stopped")).toBeVisible();
    await page.screenshot({ path: join(shots, "stop-from-web-stopped.png") });
  } finally {
    child.kill("SIGTERM");
  }
});
