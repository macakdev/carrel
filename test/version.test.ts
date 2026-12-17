import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { version } from "../src/core/version.js";

test("version is a semver string", () => {
  expect(version).toMatch(/^\d+\.\d+\.\d+$/);
});

test("the version printed by the CLI matches package.json", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
    version: string;
  };
  expect(version).toBe(pkg.version);
});
