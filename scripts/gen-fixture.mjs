#!/usr/bin/env node
// Seeded generator of a Markdown fixture folder (default: 10,000 files) for
// scale tests. Dependency-free, no network. Output defaults to
// .cache/fixtures/scale-10k in the repo (gitignored).
//
//   node scripts/gen-fixture.mjs [--out <dir>] [--files <n>] [--seed <n>] [--clean]
//
// The output root gets a marker file (.carrel-fixture). A non-empty folder
// without the marker is never touched; one with the marker is replaced only
// with --clean.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const MARKER = ".carrel-fixture";
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function parseArgs(argv) {
  const opts = { out: ".cache/fixtures/scale-10k", files: 10000, seed: 42, clean: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--clean") opts.clean = true;
    else if (a === "--out") opts.out = argv[++i];
    else if (a === "--files") opts.files = Number(argv[++i]);
    else if (a === "--seed") opts.seed = Number(argv[++i]);
    else if (a === "--help" || a === "-h") {
      console.log(
        "usage: node scripts/gen-fixture.mjs [--out <dir>] [--files <n>] [--seed <n>] [--clean]",
      );
      process.exit(0);
    } else fail(`unknown argument: ${a}`);
  }
  if (!Number.isInteger(opts.files) || opts.files < 1) fail("--files must be a positive integer");
  if (!Number.isInteger(opts.seed)) fail("--seed must be an integer");
  if (!opts.out) fail("--out needs a folder");
  opts.out = path.resolve(repoRoot, opts.out);
  return opts;
}

function fail(msg) {
  console.error(`gen-fixture: ${msg}`);
  process.exit(1);
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WORDS = (
  "archive budget cache channel client cluster config context cursor deploy " +
  "design digest domain draft engine export feature filter folder gateway " +
  "handler header import index journal kernel ledger library listing manifest " +
  "marker memory metric module network offline outline packet parser payload " +
  "pipeline policy preview profile protocol queue reader record release render " +
  "report request router runtime sample schema scope search server session " +
  "signal snapshot source storage stream summary sync table target template " +
  "thread token tracker update upload vector viewer widget window worker " +
  "anchor beacon canvas carrel ember falcon harbor juniper lantern meadow " +
  "nimbus orchid quartz saffron tundra velvet willow zephyr"
).split(" ");

function makeRng(seed) {
  const r = mulberry32(seed);
  const int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  const pick = (arr) => arr[Math.floor(r() * arr.length)];
  const words = (n) => Array.from({ length: n }, () => pick(WORDS));
  return { r, int, pick, words };
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const pad = (n, w) => String(n).padStart(w, "0");

// Phase 1: folders, files, titles and headings (so links can name anchors).
function plan(rng, fileCount) {
  const folderCount = Math.max(1, Math.round(fileCount / 25));
  const folders = [{ path: "", depth: 0 }];
  for (let i = 0; i < folderCount; i++) {
    let parent;
    do parent = rng.pick(folders);
    while (parent.depth >= 4);
    const name = `${rng.pick(WORDS)}-${pad(i, 3)}`;
    folders.push({ path: parent.path ? `${parent.path}/${name}` : name, depth: parent.depth + 1 });
  }
  const files = [];
  for (let i = 0; i < fileCount; i++) {
    const folder = rng.pick(folders);
    const ext = rng.r() < 0.05 ? ".markdown" : ".md";
    const name = `${rng.words(2).join("-")}-${pad(i, 5)}${ext}`;
    const title = `${cap(rng.words(rng.int(2, 4)).join(" "))} ${i}`;
    const headings = Array.from(
      { length: rng.int(2, 8) },
      (_, h) => `${cap(rng.words(rng.int(1, 3)).join(" "))} ${h + 1}`,
    );
    files.push({ rel: folder.path ? `${folder.path}/${name}` : name, title, headings });
  }
  return { folders, files };
}

function targetSize(rng) {
  if (rng.r() < 0.01) return rng.int(50_000, 200_000);
  // Log-normal body target; with headings, links and the last block's
  // overshoot the written files come out at a median of about 3 KB.
  const u = Math.max(rng.r(), 1e-9),
    v = rng.r();
  const normal = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  return Math.round(1800 * Math.exp(normal * 0.6));
}

function idMention(rng) {
  return rng.r() < 0.6 ? `R-${pad(rng.int(1, 120), 3)}` : `AD-${pad(rng.int(1, 40), 2)}`;
}

function sentence(rng) {
  const w = rng.words(rng.int(6, 16));
  if (rng.r() < 0.15) w.splice(rng.int(0, w.length - 1), 0, idMention(rng));
  if (rng.r() < 0.1) w.splice(rng.int(0, w.length - 1), 0, `\`${rng.pick(WORDS)}()\``);
  return `${cap(w.join(" "))}.`;
}

function paragraph(rng) {
  return Array.from({ length: rng.int(2, 6) }, () => sentence(rng)).join(" ");
}

function makeLinks(rng, self, files, stats) {
  const links = [];
  const n = rng.int(0, 12);
  const dir = path.posix.dirname(self.rel);
  for (let i = 0; i < n; i++) {
    const x = rng.r();
    if (x < 0.7) {
      let target;
      do target = rng.pick(files);
      while (target === self && files.length > 1);
      let href = path.posix.relative(dir === "." ? "" : dir, target.rel);
      if (rng.r() < 0.1) href += `#${slug(rng.pick(target.headings))}`;
      links.push(`[${target.title}](${encodeURI(href)})`);
      stats.internal++;
    } else if (x < 0.75) {
      links.push(`[${cap(rng.pick(WORDS))} notes](missing-${pad(rng.int(1, 999), 3)}.md)`);
      stats.broken++;
    } else {
      links.push(
        `[${cap(rng.pick(WORDS))} reference](https://example.com/${rng.pick(WORDS)}/${rng.int(1, 99)})`,
      );
      stats.external++;
    }
  }
  return links;
}

function block(rng) {
  const x = rng.r();
  if (x < 0.25) return Array.from({ length: rng.int(2, 6) }, () => `- ${sentence(rng)}`).join("\n");
  if (x < 0.35)
    return Array.from({ length: rng.int(2, 5) }, (_, i) => `${i + 1}. ${sentence(rng)}`).join("\n");
  return paragraph(rng);
}

function codeBlock(rng) {
  const lang = rng.pick(["ts", "js", "json", "bash", "swift"]);
  const lines = Array.from(
    { length: rng.int(3, 14) },
    () => `  ${rng.pick(WORDS)}(${rng.pick(WORDS)}, ${rng.int(0, 999)});`,
  );
  return `\`\`\`${lang}\nfunction ${rng.pick(WORDS)}() {\n${lines.join("\n")}\n}\n\`\`\``;
}

function table(rng) {
  const cols = rng.int(2, 5);
  const head = Array.from({ length: cols }, () => cap(rng.pick(WORDS)));
  const rows = Array.from(
    { length: rng.int(2, 8) },
    () =>
      `| ${Array.from({ length: cols }, (_, c) => (c === 0 && rng.r() < 0.3 ? idMention(rng) : rng.words(rng.int(1, 3)).join(" "))).join(" | ")} |`,
  );
  return [`| ${head.join(" | ")} |`, `|${" --- |".repeat(cols)}`, ...rows].join("\n");
}

// Phase 2: the body of one file, filled up to its target size.
function renderDoc(rng, file, files, stats) {
  const size = targetSize(rng);
  const links = makeLinks(rng, file, files, stats);
  const hasCode = rng.r() < 0.5;
  const hasTable = rng.r() < 0.2;
  const parts = [`# ${file.title}`, paragraph(rng)];
  let bytes = parts.join("\n\n").length;
  const perSection = Math.max(200, Math.floor(size / file.headings.length));
  file.headings.forEach((h, idx) => {
    parts.push(`${idx > 0 && rng.r() < 0.35 ? "###" : "##"} ${h}`);
    let sectionBytes = 0;
    const share = Math.ceil(links.length / (file.headings.length - idx));
    const mine = links.splice(0, share);
    if (mine.length) parts.push(`${sentence(rng)} See ${mine.join(", ")}.`);
    if (idx === 0 && hasCode) parts.push(codeBlock(rng));
    if (idx === Math.min(1, file.headings.length - 1) && hasTable) parts.push(table(rng));
    const first = block(rng);
    parts.push(first);
    sectionBytes += first.length + 2;
    while (sectionBytes < perSection && bytes + sectionBytes < size) {
      const b = block(rng);
      parts.push(b);
      sectionBytes += b.length + 2;
    }
    bytes += sectionBytes;
  });
  return `${parts.join("\n\n")}\n`;
}

function write(abs, content) {
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content);
}

// Content the scan must skip: dot dirs, node_modules, .git, non-Markdown files.
function writeSkipped(rng, out, folders, stats) {
  const skip = (rel, content) => {
    write(path.join(out, rel), content);
    stats.skipped++;
  };
  for (let i = 0; i < 50; i++)
    skip(`.hidden/${rng.pick(WORDS)}-${pad(i, 2)}.md`, `# Hidden ${i}\n\n${paragraph(rng)}\n`);
  for (let i = 0; i < 50; i++)
    skip(
      `node_modules/pkg/${rng.pick(WORDS)}-${pad(i, 2)}.md`,
      `# Package ${i}\n\n${paragraph(rng)}\n`,
    );
  skip(".git/HEAD", "ref: refs/heads/main\n");
  skip(".git/config", "[core]\n\trepositoryformatversion = 0\n");
  skip(".git/description.md", "# Not a doc\n");
  skip(".git/info/exclude.md", "# Not a doc either\n");
  const deep = folders.find((f) => f.depth >= 2) ?? folders[folders.length - 1];
  skip(`${deep.path}/node_modules/dep/readme.md`, "# Nested dependency\n");
  skip(`${deep.path}/.drafts/draft.md`, "# Nested dot dir\n");
  const png = Buffer.from(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489",
    "hex",
  );
  folders.forEach((f, i) => {
    if (i % 10 !== 0) return;
    const base = f.path ? `${f.path}/` : "";
    skip(`${base}notes-${i}.txt`, `${sentence(rng)}\n`);
    skip(`${base}data-${i}.json`, `${JSON.stringify({ id: i, name: rng.pick(WORDS) })}\n`);
    skip(`${base}image-${i}.png`, png);
  });
}

function prepareOut(opts) {
  if (!fs.existsSync(opts.out)) return;
  if (!fs.statSync(opts.out).isDirectory())
    fail(`${opts.out} exists and is not a folder; nothing written`);
  const entries = fs.readdirSync(opts.out);
  if (entries.length === 0) return;
  if (!entries.includes(MARKER))
    fail(`${opts.out} is not empty and has no ${MARKER} marker; refusing to write there`);
  if (!opts.clean) fail(`${opts.out} holds an earlier fixture; pass --clean to replace it`);
  fs.rmSync(opts.out, { recursive: true, force: true });
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  prepareOut(opts);
  const rng = makeRng(opts.seed);
  const { folders, files } = plan(rng, opts.files);
  const stats = { internal: 0, broken: 0, external: 0, skipped: 0 };
  const sizes = [];
  fs.mkdirSync(opts.out, { recursive: true });
  write(path.join(opts.out, MARKER), `carrel fixture: files=${opts.files} seed=${opts.seed}\n`);
  for (const file of files) {
    const body = renderDoc(rng, file, files, stats);
    write(path.join(opts.out, file.rel), body);
    sizes.push(Buffer.byteLength(body));
  }
  writeSkipped(rng, opts.out, folders, stats);
  sizes.sort((a, b) => a - b);
  const total = sizes.reduce((s, n) => s + n, 0);
  const q = (p) => sizes[Math.min(sizes.length - 1, Math.floor(p * sizes.length))];
  console.log(`output: ${path.relative(repoRoot, opts.out) || "."}`);
  console.log(`markdown files: ${files.length}`);
  console.log(`folders: ${folders.length - 1}`);
  console.log(`total bytes: ${total} (${(total / 1048576).toFixed(1)} MB)`);
  console.log(
    `file bytes: median ${q(0.5)}, p90 ${q(0.9)}, p99 ${q(0.99)}, max ${sizes[sizes.length - 1]}`,
  );
  console.log(
    `links: ${stats.internal + stats.broken + stats.external} (internal ${stats.internal}, broken ${stats.broken}, external ${stats.external})`,
  );
  console.log(`skipped entries written: ${stats.skipped}`);
  console.log(`seed: ${opts.seed}`);
}

main();
