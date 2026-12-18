import { type ChildProcess, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { snapshot } from "./fixture.js";

const fixture = join(import.meta.dirname, "fixtures", "parity");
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
  const log = join(mkdtempSync(join(tmpdir(), "carrel-parity-")), "opener.log");
  const child: ChildProcess = spawn(
    "node",
    [join(import.meta.dirname, "..", "dist", "cli", "main.js"), fixture, "--port", "0"],
    { env: { ...process.env, CARREL_OPENER: `log:${log}` }, stdio: "ignore" },
  );
  return { url: await waitForUrl(log), stop: () => child.kill("SIGTERM") };
}

async function open(page: Page, base: string, theme: "light" | "dark"): Promise<void> {
  await page.addInitScript((t) => localStorage.setItem("carrel-theme", t), theme);
  await page.goto(new URL("/rules.md", base).toString());
  await expect(page.locator("article h1")).toHaveText("Rendering rules");
  await expect(page.locator(".katex").first()).toBeVisible();
  await expect(page.locator(".code-block")).toHaveCount(2);
}

const KINDS = ["note", "tip", "important", "warning", "caution"];

for (const theme of ["light", "dark"] as const) {
  test(`${theme}: every rendering is there and the cards are AA`, async ({ page }) => {
    const before = snapshot(fixture);
    const { url, stop } = await serve();
    try {
      await open(page, url, theme);
      for (const kind of KINDS) {
        const card = page.locator(`.markdown-alert-${kind}`);
        await expect(card).toBeVisible();
        await expect(card.locator(".markdown-alert-title")).toHaveText(
          kind[0]?.toUpperCase() + kind.slice(1),
        );
      }
      // chips and the table behind "all properties"
      await expect(page.locator(".fm-chips .fm-chip-status")).toHaveText("approved");
      await expect(page.locator(".fm-chips .fm-chip", { hasText: "owner: Juraj" })).toBeVisible();
      const props = page.locator("details.frontmatter");
      await props.locator("summary").click();
      await expect(props.locator("table")).toBeVisible();
      await expect(props.locator("th", { hasText: "owner" })).toBeVisible();
      await props.locator("summary").click();
      // footnote both ways, mark, emoji
      await expect(page.locator("sup.footnote-ref a")).toHaveAttribute("href", "#fn1");
      await expect(page.locator("li#fn1 a.footnote-backref")).toHaveAttribute("href", "#fnref1");
      await expect(page.locator("sup#fnref1")).toHaveCount(1);
      await expect(page.locator("article mark")).toHaveText("marked text");
      await expect(page.locator("article")).toContainText("\u{1F389}");
      // stray dollars stay text; display math is KaTeX
      await expect(page.locator("article")).toContainText("costs stay $5 and $10");
      await expect(
        page
          .locator(
            ".math-display .katex-display, .math-display.katex-display, .math-display .katex",
          )
          .first(),
      ).toBeVisible();
      // invalid math keeps its source and shows a note
      await expect(page.locator(".math-error")).toContainText("Math error");
      await expect(page.locator(".math-inline", { hasText: "\\frac{1" })).toBeVisible();

      const ratios = await page.evaluate((kinds) => {
        const parse = (c: string) => (c.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
        const lum = (c: string) => {
          const [r, g, b] = parse(c).map((v) => {
            const x = (v as number) / 255;
            return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * (r as number) + 0.7152 * (g as number) + 0.0722 * (b as number);
        };
        const ratio = (a: string, b: string) => {
          const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
          return (hi + 0.05) / (lo + 0.05);
        };
        return kinds.map((k) => {
          const card = document.querySelector(`.markdown-alert-${k}`) as HTMLElement;
          const label = card.querySelector(".markdown-alert-title") as HTMLElement;
          const body = card.querySelector(".markdown-alert-body p") as HTMLElement;
          const cs = getComputedStyle(card);
          const ls = getComputedStyle(label);
          return {
            kind: k,
            text: ratio(getComputedStyle(body).color, cs.backgroundColor),
            label: ratio(ls.color, ls.backgroundColor),
          };
        });
      }, KINDS);
      for (const r of ratios) {
        expect(r.text, `${r.kind} text`).toBeGreaterThanOrEqual(4.5);
        expect(r.label, `${r.kind} label`).toBeGreaterThanOrEqual(4.5);
      }

      mkdirSync(shots, { recursive: true });
      await page.screenshot({ path: join(shots, `render-parity-${theme}.png`), fullPage: true });
    } finally {
      stop();
    }
    expect(snapshot(fixture)).toBe(before);
  });
}

test("copy buttons copy the code and the heading link", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const { url, stop } = await serve();
  try {
    await open(page, url, "light");
    const block = page.locator(".code-block").first();
    await expect(block.locator(".code-lang")).toHaveText("ts");
    await block.hover();
    await block.locator(".code-copy").click();
    await expect(block.locator(".code-copy")).toHaveText("Copied");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      "const md = new MarkdownIt({ html: true });",
    );

    const h = page.locator("article h2#alerts");
    await h.hover();
    const btn = h.locator(".heading-copy");
    await expect(btn).toBeVisible();
    await btn.click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      new URL("/rules.md#alerts", url).toString(),
    );
    // keyboard focus shows the button too
    await page.locator("article h2#inline").hover({ position: { x: 1, y: 1 } });
    await page.locator("article h2#code .heading-copy").focus();
    await expect(page.locator("article h2#code .heading-copy")).toBeVisible();
  } finally {
    stop();
  }
});

test("KaTeX is requested only for a document with math", async ({ page }) => {
  const { url, stop } = await serve();
  try {
    const seen: string[] = [];
    page.on("request", (req) => {
      if (/katex/i.test(req.url())) seen.push(req.url());
    });
    await page.goto(new URL("/plain.md", url).toString());
    await expect(page.locator("article h1")).toHaveText("Plain");
    await expect(page.locator(".code-block")).toHaveCount(1);
    await page.waitForLoadState("networkidle");
    expect(seen).toEqual([]);
    expect(await page.locator("article").textContent()).toContain("$5 and $10");

    await page.goto(new URL("/rules.md", url).toString());
    await expect(page.locator(".katex").first()).toBeVisible();
    expect(seen.length).toBeGreaterThan(0);
  } finally {
    stop();
  }
});

test("printing from the dark theme hides the chrome and prints light", async ({ page }) => {
  const { url, stop } = await serve();
  try {
    await open(page, url, "dark");
    await page.emulateMedia({ media: "print" });
    for (const sel of [".shell > header", ".shell > nav", ".shell > aside"])
      await expect(page.locator(sel)).toBeHidden();
    const look = await page.evaluate(() => ({
      body: getComputedStyle(document.body).backgroundColor,
      text: getComputedStyle(document.querySelector("article") as HTMLElement).color,
      card: getComputedStyle(document.querySelector(".markdown-alert-note") as HTMLElement)
        .backgroundColor,
    }));
    expect(look.body).toBe("rgb(255, 255, 255)");
    expect(look.text).toBe("rgb(23, 24, 26)");
    expect(look.card).toBe("rgb(241, 245, 254)");
    await expect(page.locator(".code-copy").first()).toBeHidden();
  } finally {
    stop();
  }
});
