import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { budget, makeScaleFixture } from "../e2e/fixture.js";
import { buildDocIndex } from "../src/core/doc-index.js";
import { scan } from "../src/core/scan.js";

test("scan + parse + link index of 10,000 documents: median of 5 under 2 s", async () => {
  const dir = join(mkdtempSync(join(tmpdir(), "carrel-scale-")), "fixture");
  makeScaleFixture(dir);
  const times: number[] = [];
  let count = 0;
  for (let run = 0; run < 5; run++) {
    const start = performance.now();
    const paths = await scan(dir);
    const index = await buildDocIndex(dir, paths);
    times.push(performance.now() - start);
    count = index.docs.size;
  }
  const median = [...times].sort((a, b) => a - b)[2] as number;
  console.log(
    `doc-index timings (ms): ${times.map((t) => t.toFixed(0)).join(", ")}; median ${median.toFixed(0)}`,
  );
  expect(count).toBe(10_000);
  expect(median).toBeLessThan(budget(2000));
}, 60_000);
