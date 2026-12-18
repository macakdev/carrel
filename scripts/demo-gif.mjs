// Records a scripted tour of carrel and turns it into docs/assets/demo.gif.
//   pnpm run build && node scripts/demo-gif.mjs
// Needs ffmpeg on the PATH. The tour runs on a temporary copy of examples/demo-docs,
// so the live-reload step never writes into the repository.
import { execFileSync, spawn } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";

const root = resolve(import.meta.dirname, "..");
const out = join(root, "docs", "assets");
mkdirSync(out, { recursive: true });

const work = mkdtempSync(join(tmpdir(), "carrel-demo-"));
const folder = join(work, "demo-docs");
cpSync(join(root, "examples", "demo-docs"), folder, { recursive: true });

const server = spawn(
  "node",
  [join(root, "dist", "cli", "main.js"), folder, "--port", "0", "--no-open"],
  {
    env: {
      ...process.env,
      CARREL_OPENER: `log:${join(work, "opener.log")}`,
      CARREL_STATE_DIR: join(work, "state"),
    },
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
const size = { width: 1280, height: 800 };
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: size,
  recordVideo: { dir: join(work, "video"), size },
});

// Playwright does not draw the mouse in a recording, so draw one.
await context.addInitScript(() => {
  const draw = () => {
    const cursor = document.createElement("div");
    cursor.style.cssText =
      "position:fixed;z-index:2147483647;pointer-events:none;left:-40px;top:-40px;width:26px;height:26px;" +
      "transition:left 0s,top 0s;filter:drop-shadow(0 1px 2px rgba(0,0,0,.45))";
    cursor.innerHTML =
      '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2l15 9.5-6.6 1.4 3.6 6.7-3 1.6-3.6-6.7L4 19z" fill="#fff" stroke="#111" stroke-width="1.5" stroke-linejoin="round"/></svg>';
    const ring = document.createElement("div");
    ring.style.cssText =
      "position:fixed;z-index:2147483646;pointer-events:none;width:34px;height:34px;margin:-17px 0 0 -17px;" +
      "border-radius:50%;border:3px solid #2457d6;opacity:0;transform:scale(.4)";
    document.body.append(ring, cursor);
    addEventListener(
      "mousemove",
      (e) => {
        cursor.style.left = `${e.clientX - 4}px`;
        cursor.style.top = `${e.clientY - 2}px`;
      },
      true,
    );
    addEventListener(
      "mousedown",
      (e) => {
        ring.style.left = `${e.clientX}px`;
        ring.style.top = `${e.clientY}px`;
        ring.animate(
          [
            { opacity: 0.9, transform: "scale(.4)" },
            { opacity: 0, transform: "scale(1.4)" },
          ],
          { duration: 450, easing: "ease-out" },
        );
      },
      true,
    );
  };
  if (document.body) draw();
  else addEventListener("DOMContentLoaded", draw);
});

const page = await context.newPage();
const pause = (ms) => page.waitForTimeout(ms);

async function moveTo(locator, steps = 30) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("element has no box");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps });
}

async function clickOn(locator) {
  await moveTo(locator);
  await pause(180);
  await page.mouse.down();
  await page.mouse.up();
}

// A negative total scrolls up.
async function scrollBy(total, stepPx = 24, every = 16) {
  const dir = Math.sign(total);
  for (let done = 0; done < Math.abs(total); done += stepPx) {
    await page.mouse.wheel(0, dir * stepPx);
    await pause(every);
  }
}

let videoPath;
try {
  await page.goto(`${url}/`);
  await page.getByRole("heading", { level: 1 }).first().waitFor();
  await page.mouse.move(640, 420);
  await pause(1200);

  // 1. Open a document with a diagram.
  await clickOn(page.getByRole("treeitem", { name: "architecture.md" }));
  await page.getByRole("heading", { name: "Architecture", level: 1 }).waitFor();
  await pause(1700);
  await moveTo(page.locator("main"), 20);
  await scrollBy(420);
  await pause(500);

  // 2. Follow a link between documents.
  await clickOn(
    page.locator("article").getByRole("link", { name: "The sync engine", exact: true }).first(),
  );
  await page.getByRole("heading", { name: "The sync engine", level: 1 }).waitFor();
  await pause(900);

  // 3. Scroll to "Linked from".
  await moveTo(page.locator("main"), 20);
  await scrollBy(2400, 40, 12);
  await page.getByTestId("linked-from").waitFor();
  await pause(500);
  await clickOn(page.getByTestId("linked-from").getByRole("heading")); // it starts collapsed
  await pause(1600);

  // 4. Search. The whole page scrolled, so go back to the header first.
  await moveTo(page.locator("main"), 15);
  await scrollBy(-4000, 80, 10);
  await pause(300);
  await clickOn(page.getByRole("button", { name: /Search in/ }));
  await pause(300);
  await page.keyboard.type("relay", { delay: 110 });
  await page.getByRole("option").first().waitFor();
  await pause(1300);
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: /AD-05/, level: 2 }).first().waitFor();
  await pause(900);

  // 5. Dark theme (the page scrolled to the heading, so go back to the header).
  await moveTo(page.locator("main"), 15);
  await scrollBy(-4000, 80, 10);
  await pause(300);
  await clickOn(page.getByTestId("theme-toggle"));
  await pause(1500);
  await clickOn(page.getByTestId("theme-toggle"));
  await pause(500);

  // 6. Live reload: change the title in the file while the page is open.
  await clickOn(page.getByRole("treeitem", { name: "README.md" }));
  await page.getByRole("heading", { name: "Lumen handbook", level: 1 }).waitFor();
  await moveTo(page.locator("main"), 15);
  await pause(1000);
  const file = join(folder, "README.md");
  writeFileSync(
    file,
    readFileSync(file, "utf8").replace("# Lumen handbook", "# Lumen handbook (edited live)"),
  );
  await page.getByRole("heading", { name: "Lumen handbook (edited live)", level: 1 }).waitFor();
  await pause(1800);

  videoPath = await page.video().path();
  await context.close();
} finally {
  await browser.close();
  server.kill();
}

// webm -> gif with a generated palette (small and sharp).
const gif = join(out, "demo.gif");
const tmpGif = join(work, "demo.gif");
const width = process.env.GIF_WIDTH ?? "800";
const fps = process.env.GIF_FPS ?? "12";
execFileSync("ffmpeg", [
  "-y",
  "-loglevel",
  "error",
  "-ss",
  "0.6",
  "-i",
  videoPath,
  "-vf",
  `fps=${fps},scale=${width}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=80:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`,
  tmpGif,
]);
renameSync(tmpGif, gif);
console.log(`wrote ${gif}`);
