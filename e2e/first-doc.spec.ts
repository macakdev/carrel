import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, expect, test } from "@playwright/test";
import { budget, MARKER, makeFixture, snapshot } from "./fixture.js";

const main = join(import.meta.dirname, "..", "dist", "cli", "main.js");

async function waitForUrl(log: string): Promise<string> {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    try {
      const url = readFileSync(log, "utf8").trim().split("\n")[0];
      if (url) return url;
    } catch {
      // not written yet
    }
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error("the opener log never got a URL");
}

test("first document text appears in under 2 s (median of 5, 200 files)", async () => {
  const work = mkdtempSync(join(tmpdir(), "carrel-first-doc-"));
  const fixture = join(work, "fixture");
  makeFixture(fixture);
  const before = snapshot(fixture);

  const browser = await chromium.launch();
  const times: number[] = [];
  try {
    // Warm-up: browser launch is the harness, not carrel.
    await (await browser.newContext()).newPage();

    for (let run = 0; run < 5; run++) {
      const log = join(work, `opener-${run}.log`);
      const start = performance.now();
      const child = spawn("node", [main, fixture, "--port", "0"], {
        env: { ...process.env, CARREL_OPENER: `log:${log}`, CARREL_STATE_DIR: `${log}.state` },
        stdio: "ignore",
      });
      const context = await browser.newContext();
      try {
        const url = await waitForUrl(log);
        const page = await context.newPage();
        await page.goto(url);
        await expect(page.getByText(MARKER)).toBeVisible();
        times.push(performance.now() - start);
      } finally {
        child.kill("SIGTERM");
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }

  const sorted = [...times].sort((a, b) => a - b);
  const median = sorted[2] as number;
  console.log(
    `first-doc timings (ms): ${times.map((t) => t.toFixed(0)).join(", ")}; median ${median.toFixed(0)}`,
  );
  expect(median).toBeLessThan(budget(2000));
  expect(snapshot(fixture)).toBe(before);
});
