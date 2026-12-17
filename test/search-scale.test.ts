import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { budget, makeScaleFixture } from "../e2e/fixture.js";
import { createSearchIndex } from "../src/server/search-index.js";

const QUERIES = ["pipeline snapshot", "harbor", "cache cluster", "offline sync", "pip"];

test("search over 10,000 documents: median of 5 queries under 300 ms", async () => {
  const dir = join(mkdtempSync(join(tmpdir(), "carrel-search-scale-")), "fixture");
  makeScaleFixture(dir);
  const idx = createSearchIndex(dir);
  const t0 = performance.now();
  const first = await idx.search("pipeline");
  const build = performance.now() - t0;
  expect(first.docs).toBe(10_000);

  const times: number[] = [];
  let hits = 0;
  for (const q of QUERIES) {
    const start = performance.now();
    const a = await idx.search(q);
    times.push(performance.now() - start);
    hits += a.results.length;
  }
  const median = [...times].sort((a, b) => a - b)[2] as number;
  console.log(
    `search build ${build.toFixed(0)} ms; queries (ms): ${times.map((t) => t.toFixed(1)).join(", ")}; median ${median.toFixed(1)}`,
  );
  expect(hits).toBeGreaterThan(0);
  expect(median).toBeLessThan(budget(300));
}, 120_000);
