import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const generator = join(import.meta.dirname, "..", "scripts", "gen-fixture.mjs");

export const MARKER = "First document marker";

/**
 * A time budget in ms. The requirements are measured on a normal developer machine; a shared CI
 * runner is several times slower, so there the budget is multiplied (3 when CI is set). Set
 * TIMING_FACTOR to override, for example 2 on a slow laptop.
 */
export function budget(ms: number): number {
  const factor = Number(process.env.TIMING_FACTOR) || (process.env.CI ? 3 : 1);
  return ms * factor;
}

/** 200 Markdown files: README.md with the marker, 199 more spread over 10 folders. */
export function makeFixture(dir: string): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "README.md"), `# Fixture\n\n${MARKER}\n`);
  for (let i = 0; i < 199; i++) {
    const folder = join(dir, `section-${i % 10}`);
    mkdirSync(folder, { recursive: true });
    const body = `# Document ${i}\n\nParagraph one of document ${i}.\n\nParagraph two.\n\n- item a\n- item b\n`;
    writeFileSync(join(folder, `doc-${i}.md`), body);
  }
}

/** Recursive listing of path, content hash and mtime; equal before and after means untouched. */
export function snapshot(dir: string): string {
  const lines: string[] = [];
  const walk = (d: string, rel: string) => {
    for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) =>
      a.name < b.name ? -1 : 1,
    )) {
      const p = join(d, e.name);
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) {
        lines.push(`${r}/ ${statSync(p).mtimeMs}`);
        walk(p, r);
      } else {
        const hash = createHash("sha256").update(readFileSync(p)).digest("hex");
        lines.push(`${r} ${hash} ${statSync(p).mtimeMs}`);
      }
    }
  };
  walk(dir, "");
  return lines.join("\n");
}

/** Generates the seeded 10,000-file folder with scripts/gen-fixture.mjs into dir (empty or new). */
export function makeScaleFixture(dir: string): void {
  execFileSync("node", [generator, "--out", dir, "--files", "10000"], { stdio: "ignore" });
}
