import { type ChildProcess, spawn } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { snapshot } from "./fixture.js";

const fixture = join(import.meta.dirname, "fixtures", "rich");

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

function rgb(color: string): [number, number, number] {
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(color);
  if (!m) throw new Error(`not an rgb color: ${color}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

async function checkDocument(page: Page, scheme: "light" | "dark"): Promise<void> {
  const article = page.locator("article");
  // highlighted: the ts block has colored token spans and its text is unchanged
  const ts = page.locator("pre > code.language-ts");
  await expect(ts.locator("span").first()).toBeVisible();
  const colors = await ts
    .locator("span")
    .evaluateAll((els) => new Set(els.map((e) => getComputedStyle(e).color)).size);
  expect(colors).toBeGreaterThan(2);
  expect(await ts.textContent()).toContain("export function greet(name: string): string {");
  // the unknown language stays plain
  const plain = page.locator("pre > code.language-nosuchlang");
  await expect(plain).toHaveText("plain text stays plain\n");
  expect(await plain.locator("span").count()).toBe(0);
  // one diagram is drawn, the invalid one keeps its source and shows a note
  const figure = page.locator("figure.diagram");
  await expect(figure).toHaveCount(1);
  await expect(figure.locator("svg")).toBeVisible();
  await expect(page.locator("p.diagram-error")).toHaveCount(1);
  await expect(page.locator("p.diagram-error")).toContainText("Diagram error:");
  await expect(page.locator("pre > code.language-mermaid")).toHaveCount(1);
  await expect(page.locator("pre > code.language-mermaid")).toContainText("A --> --> B [");
  // no Mermaid leftovers in the body
  expect(
    await page.locator("body > [id^='dcarrel-diagram'], body > [id^='carrel-diagram']").count(),
  ).toBe(0);
  // theme follows the system
  const bg = rgb(await page.evaluate(() => getComputedStyle(document.body).backgroundColor));
  const lum = (bg[0] + bg[1] + bg[2]) / 3;
  if (scheme === "dark") expect(lum).toBeLessThan(60);
  else expect(lum).toBeGreaterThan(240);
  // measure: characters per line of the long paragraph
  const perLine = await article
    .locator("p")
    .last()
    .evaluate((p) => {
      const style = getComputedStyle(p);
      const ctx = document.createElement("canvas").getContext("2d");
      if (!ctx) return 0;
      ctx.font = `${style.fontSize} ${style.fontFamily}`;
      const text = p.textContent ?? "";
      return p.getBoundingClientRect().width / (ctx.measureText(text).width / text.length);
    });
  expect(perLine).toBeGreaterThanOrEqual(65);
  expect(perLine).toBeLessThanOrEqual(100);
}

for (const scheme of ["light", "dark"] as const) {
  test(`rich document in the ${scheme} scheme`, async ({ page }) => {
    const log = join(mkdtempSync(join(tmpdir(), "carrel-rich-")), "opener.log");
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
      const url = await waitForUrl(log);
      const hosts = new Set<string>();
      page.on("request", (req) => hosts.add(new URL(req.url()).hostname));
      // The system scheme is ignored (AD-25): emulate the opposite one and choose through the stored theme.
      await page.emulateMedia({ colorScheme: scheme === "dark" ? "light" : "dark" });
      await page.addInitScript((t) => localStorage.setItem("carrel-theme", t), scheme);
      await page.goto(url);
      await checkDocument(page, scheme);
      await page.screenshot({
        path: join(import.meta.dirname, "screenshots", `render-rich-${scheme}.png`),
        fullPage: true,
      });
      expect([...hosts]).toEqual(["127.0.0.1"]);
      expect(snapshot(fixture)).toBe(before);
    } finally {
      child.kill("SIGTERM");
    }
  });
}
