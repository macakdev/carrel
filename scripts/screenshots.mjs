// Regenerates the images in docs/assets from the real app and examples/demo-docs.
//   pnpm run build && node scripts/screenshots.mjs
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";

const root = resolve(import.meta.dirname, "..");
const demo = join(root, "examples", "demo-docs");
const out = join(root, "docs", "assets");
mkdirSync(out, { recursive: true });

const work = mkdtempSync(join(tmpdir(), "carrel-shots-"));
const log = join(work, "opener.log");

const server = spawn(
  "node",
  [join(root, "dist", "cli", "main.js"), demo, "--port", "0", "--no-open"],
  {
    env: { ...process.env, CARREL_OPENER: `log:${log}`, CARREL_STATE_DIR: join(work, "state") },
    stdio: ["ignore", "pipe", "inherit"],
  },
);

async function serverUrl() {
  let text = "";
  server.stdout.on("data", (d) => {
    text += d;
  });
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const m = text.match(/http:\/\/127\.0\.0\.1:\d+/);
    if (m) return m[0];
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error("carrel did not print a URL");
}

const url = await serverUrl();
const browser = await chromium.launch();

async function open(theme, size, path) {
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: 2 });
  await context.addInitScript((t) => localStorage.setItem("carrel-theme", t), theme);
  const page = await context.newPage();
  await page.goto(`${url}${path}`);
  await page.getByRole("heading", { level: 1 }).first().waitFor();
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1200); // Mermaid and highlighting run after first paint
  return { page, context };
}

const wide = { width: 1440, height: 900 };

for (const theme of ["light", "dark"]) {
  const { page, context } = await open(theme, wide, "/architecture.md");
  await page.screenshot({ path: join(out, `screenshot-${theme}.png`) });
  await context.close();
}

{
  const { page, context } = await open("light", wide, "/");
  await page.keyboard.press("Control+k");
  await page.keyboard.type("sync");
  await page.getByRole("option").first().waitFor();
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(out, "screenshot-search.png") });
  await context.close();
}

{
  const { page, context } = await open("light", wide, "/guides/sync-engine.md");
  const linked = page.getByTestId("linked-from");
  await linked.waitFor();
  await linked.getByRole("heading").click(); // it starts collapsed
  await linked.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  // The page ends with blank padding; keep only the content.
  await page.screenshot({
    path: join(out, "screenshot-linked-from.png"),
    clip: { x: 0, y: 0, width: 1440, height: 830 },
  });
  await context.close();
}

{
  const { page, context } = await open("light", { width: 700, height: 900 }, "/requirements.md");
  await page.screenshot({ path: join(out, "screenshot-narrow.png") });
  await context.close();
}

// Social preview, 1280x640: logo, tagline and the light screenshot.
{
  const logo = readFileSync(join(out, "logo.svg"), "utf8");
  const shot = readFileSync(join(out, "screenshot-light.png")).toString("base64");
  const html = `<!doctype html><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0}
    body{width:1280px;height:640px;overflow:hidden;background:#f4f6fb;
      font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Helvetica,Arial,sans-serif;
      color:#17181a;position:relative}
    .copy{position:absolute;left:72px;top:96px;width:470px}
    .logo{width:96px;height:96px}
    h1{font-size:76px;letter-spacing:-2px;margin-top:28px}
    p{font-size:30px;line-height:1.3;color:#40444b;margin-top:16px}
    code{display:inline-block;margin-top:34px;font:600 26px ui-monospace,Menlo,Consolas,monospace;
      background:#17181a;color:#fff;padding:12px 22px;border-radius:12px}
    .shot{position:absolute;left:600px;top:84px;width:760px;border-radius:16px;
      box-shadow:0 30px 70px rgba(20,30,60,.28);border:1px solid #d9dde6}
  </style>
  <div class="copy">
    <div class="logo">${logo}</div>
    <h1>carrel</h1>
    <p>Read a folder of Markdown in your browser. Local and read-only.</p>
    <code>npx carrel-md</code>
  </div>
  <img class="shot" src="data:image/png;base64,${shot}">`;
  const context = await browser.newContext({ viewport: { width: 1280, height: 640 } });
  const page = await context.newPage();
  const file = join(work, "social.html");
  writeFileSync(file, html);
  await page.goto(`file://${file}`);
  await page.screenshot({ path: join(out, "social-preview.png") });
  await context.close();
}

await browser.close();
server.kill();
console.log(`wrote images to ${out}`);
