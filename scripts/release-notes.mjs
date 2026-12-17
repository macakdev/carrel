// Prints the CHANGELOG.md section of a release, for the GitHub release page.
//   node scripts/release-notes.mjs v0.1.0
import { readFileSync } from "node:fs";
import { join } from "node:path";

const tag = process.argv[2];
if (!tag) {
  console.error("usage: node scripts/release-notes.mjs <tag, for example v0.1.0>");
  process.exit(1);
}
const version = tag.replace(/^v/, "");
const lines = readFileSync(join(import.meta.dirname, "..", "CHANGELOG.md"), "utf8").split("\n");
const start = lines.findIndex((l) => l.startsWith(`## [${version}]`));
if (start === -1) {
  console.error(`CHANGELOG.md has no section "## [${version}]"`);
  process.exit(1);
}
let end = lines.findIndex((l, i) => i > start && (l.startsWith("## [") || /^\[[^\]]+\]: /.test(l)));
if (end === -1) end = lines.length;
const body = lines
  .slice(start + 1, end)
  .join("\n")
  .trim();
if (!body) {
  console.error(`The CHANGELOG.md section for ${version} is empty`);
  process.exit(1);
}
console.log(body);
