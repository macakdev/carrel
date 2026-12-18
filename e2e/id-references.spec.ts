import { type ChildProcess, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { snapshot } from "./fixture.js";

const fixture = join(import.meta.dirname, "fixtures", "ids");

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

test("IDs link to their definition, unknown ones are marked and ambiguous ones name candidates", async ({
  page,
}) => {
  const log = join(mkdtempSync(join(tmpdir(), "carrel-ids-")), "opener.log");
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
    const url = (await waitForUrl(log)).replace(/\/$/, "");
    await page.setViewportSize({ width: 1280, height: 600 });
    await page.goto(`${url}/README.md`);
    await expect(page.getByRole("heading", { name: "Product" })).toBeVisible();
    await page.evaluate(() => {
      (window as unknown as { marker: string }).marker = "alive";
    });

    // Unresolved: icon, ID and words; inert.
    const broken = page.locator("span.broken-link");
    await expect(broken).toHaveCount(1);
    await expect(broken).toContainText("R-999");
    await expect(broken).toContainText("\u26a0");
    await expect(broken).toContainText("(unresolved ID)");
    await expect(broken).toHaveAttribute("title", "Unresolved ID: R-999");

    // Ambiguous: both candidates are links.
    const ambiguous = page.locator("span.id-ambiguous");
    await expect(ambiguous).toContainText("R-001");
    await expect(ambiguous.getByRole("link")).toHaveCount(2);
    await expect(ambiguous.getByRole("link").nth(0)).toHaveAttribute(
      "href",
      "/ids/old/requirements.md#r-001-superseded-requirement",
    );

    // Table-only ID: the mention links to the row, the row's doc lists it in Linked from.
    await expect(page.getByRole("link", { name: "IN-033", exact: true })).toHaveAttribute(
      "href",
      "/ids/inbox.md#id-in-033",
    );
    // Non-IDs stay plain text.
    await expect(page.locator("article")).toContainText("SHA-256");
    await expect(page.locator("article a", { hasText: /SHA-256|CWE-78|UTF-8/ })).toHaveCount(0);
    // AD-12 is defined only by a table row in decisions.md.
    await expect(page.getByRole("link", { name: "AD-12", exact: true })).toHaveAttribute(
      "href",
      "/ids/decisions.md#id-ad-12",
    );

    // Code stays as it is.
    await expect(page.locator("article code", { hasText: "R-013" })).toHaveCount(1);
    await expect(page.locator("article code a")).toHaveCount(0);

    mkdirSync(join(import.meta.dirname, "screenshots"), { recursive: true });
    await page.screenshot({ path: join(import.meta.dirname, "screenshots", "id-references.png") });

    // A resolved ID opens its heading in place.
    await page.getByRole("link", { name: "R-013", exact: true }).first().click();
    await expect(page.getByRole("heading", { name: "R-013 ID references" })).toBeInViewport();
    expect(new URL(page.url()).pathname + new URL(page.url()).hash).toBe(
      "/ids/requirements.md#r-013-id-references",
    );

    // An ID in the requirement links on to the decision far down the page.
    await page.getByRole("link", { name: "AD-11", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "AD-11 Minimal ID references" }),
    ).toBeInViewport();
    expect(new URL(page.url()).hash).toBe("#ad-11-minimal-id-references");

    // A list item definition is the target of its ID.
    await page.goBack();
    await page.goBack();
    await page.getByRole("link", { name: "D-04", exact: true }).click();
    await expect(page.locator("li#id-d-04")).toBeInViewport();
    expect(new URL(page.url()).hash).toBe("#id-d-04");
    expect(await page.evaluate(() => (window as unknown as { marker?: string }).marker)).toBe(
      "alive",
    );

    // AD-03 is defined by a row and a heading: the mention links to the heading, not an ambiguous list.
    await page.goto(`${url}/requirements.md`);
    await expect(page.locator("span.id-ambiguous")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "AD-03", exact: true })).toHaveAttribute(
      "href",
      "/ids/decisions.md#ad-03-read-only-and-local-security",
    );
    await page.goto(`${url}/inbox.md`);
    await expect(page.locator("tr#id-in-033")).toBeVisible();
    await expect(page.getByTestId("linked-from")).toContainText("README.md");
  } finally {
    child.kill();
  }
  expect(snapshot(fixture)).toBe(before);
});
