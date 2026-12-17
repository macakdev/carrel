#!/usr/bin/env node
// Benchmark of the start path on a Markdown folder.
//
//   node bench.mjs <folder>              5 fresh runs, run 1 + median per metric,
//                                        then checks the folder is unchanged
//   node bench.mjs --run-once <folder>   one measured run, one JSON line
//   node bench.mjs --self-test           small generated fixture, pass/fail checks
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  QUERIES, buildLinkIndex, buildSearch, firstDoc, parseAll, scan, updateOne,
} from './pipeline.mjs';

const THIS = fileURLToPath(import.meta.url);
const REPO = path.resolve(path.dirname(THIS), '../..');
const MB = 1024 * 1024;
const RUNS = 5;
const round = (n) => Math.round(n * 100) / 100;
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

// One measured run in this process. Times marked "since process start"
// include node boot and module load; the others are stage durations.
export async function runOnce(root) {
  const bootMs = performance.now();
  global.gc?.();
  const heapBase = process.memoryUsage().heapUsed;

  let t = performance.now();
  const { files, dirs } = await scan(root);
  const scanMs = performance.now() - t;

  t = performance.now();
  const first = await firstDoc(root, files);
  const firstDocRenderMs = performance.now() - t;
  const firstDocMs = performance.now(); // since process start

  t = performance.now();
  const { docs, parseCpuMs, bytes } = await parseAll(root, files);
  const parseMs = performance.now() - t;

  t = performance.now();
  const links = buildLinkIndex(docs);
  const linkIndexMs = performance.now() - t;
  const indexReadyMs = performance.now(); // since process start

  t = performance.now();
  const search = buildSearch(docs);
  const searchBuildMs = performance.now() - t;

  const queryMs = [];
  let queryHits = 0;
  for (const { q, opts } of QUERIES) {
    t = performance.now();
    queryHits += search.search(q, opts).length;
    queryMs.push(performance.now() - t);
  }

  const changed = files[files.length >> 1];
  t = performance.now();
  const src = fs.readFileSync(path.join(root, changed), 'utf8');
  const rel = path.posix.relative(path.posix.dirname(changed), files[0]);
  updateOne({ docs, links, search }, changed, `${src}\n## Quokka heading\n\nSee [first](${rel}).\n`);
  const updateOneMs = performance.now() - t;

  global.gc?.();
  const mem = process.memoryUsage();
  const searchIndexBytes = JSON.stringify(search).length;
  return {
    bootMs: round(bootMs),
    scanMs: round(scanMs),
    parseMs: round(parseMs),
    parseCpuMs: round(parseCpuMs),
    linkIndexMs: round(linkIndexMs),
    startMs: round(scanMs + parseMs + linkIndexMs),
    firstDocRenderMs: round(firstDocRenderMs),
    firstDocMs: round(firstDocMs),
    indexReadyMs: round(indexReadyMs),
    searchBuildMs: round(searchBuildMs),
    queryMedianMs: round(median(queryMs)),
    queryMaxMs: round(Math.max(...queryMs)),
    updateOneMs: round(updateOneMs),
    heapMB: round((mem.heapUsed - heapBase) / MB),
    heapUsedMB: round(mem.heapUsed / MB),
    rssMB: round(mem.rss / MB),
    searchIndexMB: round(searchIndexBytes / MB),
    counts: {
      files: files.length, dirs, bytes, internalLinks: links.internal, brokenLinks: links.broken,
      linkTargets: links.incoming.size, ids: links.ids.size, queries: QUERIES.length, queryHits,
      firstDoc: first.path,
    },
  };
}

// path -> { size, mtimeMs, sha256 } for every file under root, dot dirs included.
export function snapshot(root) {
  const out = new Map();
  (function walk(rel) {
    for (const e of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(r);
      else if (e.isFile()) {
        const abs = path.join(root, r);
        const st = fs.statSync(abs);
        const sha256 = createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
        out.set(r, { size: st.size, mtimeMs: st.mtimeMs, sha256 });
      }
    }
  })('');
  return out;
}

export function diffSnapshots(a, b) {
  const diffs = [];
  for (const [p, x] of a) {
    const y = b.get(p);
    if (!y) diffs.push(`removed ${p}`);
    else if (x.size !== y.size || x.mtimeMs !== y.mtimeMs || x.sha256 !== y.sha256) diffs.push(`changed ${p}`);
  }
  for (const p of b.keys()) if (!a.has(p)) diffs.push(`added ${p}`);
  return diffs;
}

function spawnRunOnce(folder) {
  const r = spawnSync(process.execPath, ['--expose-gc', THIS, '--run-once', folder], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`run-once failed (${r.status}): ${r.stderr.trim()}`);
  return JSON.parse(r.stdout.trim().split('\n').pop());
}

const METRICS = [
  ['scanMs', 'scan'], ['parseMs', 'parse (read + markdown-it)'], ['parseCpuMs', '  of which parse CPU (sum)'],
  ['linkIndexMs', 'link index'], ['startMs', 'scan + parse + link index'],
  ['bootMs', 'node boot + module load'], ['firstDocRenderMs', 'first doc read + render'],
  ['firstDocMs', 'first doc readable (since process start)'],
  ['indexReadyMs', 'link index complete (since process start)'],
  ['searchBuildMs', 'search build (MiniSearch addAll)'], ['queryMedianMs', 'search query median'],
  ['queryMaxMs', 'search query max'], ['updateOneMs', 'one-file update (read + links + search)'],
  ['heapMB', 'heap held by docs + indexes (MB)'], ['heapUsedMB', 'heap used total (MB)'],
  ['rssMB', 'rss (MB)'], ['searchIndexMB', 'serialised search index (MB)'],
];

async function bench(folderArg) {
  const folder = path.resolve(folderArg);
  if (!fs.existsSync(folder)) throw new Error(`no such folder: ${folder}`);
  const cpu = os.cpus();
  console.log(`machine: ${cpu[0]?.model ?? os.arch()}, ${cpu.length} cores, ${Math.round(os.totalmem() / 1024 ** 3)} GB, ${os.platform()} ${os.release()}`);
  console.log(`node: ${process.version}`);
  console.log(`folder: ${path.relative(REPO, folder) || folder}`);
  const before = snapshot(folder);
  const runs = [];
  for (let i = 1; i <= RUNS; i++) {
    const r = spawnRunOnce(folder);
    runs.push(r);
    console.log(`run ${i}: start ${r.startMs} ms, first doc ${r.firstDocMs} ms, search build ${r.searchBuildMs} ms, query median ${r.queryMedianMs} ms`);
  }
  console.log(`counts: ${JSON.stringify(runs[0].counts)}`);
  const summary = {};
  console.log(`\n${'metric'.padEnd(44)}${'run 1'.padStart(10)}${'median'.padStart(10)}${'min'.padStart(10)}${'max'.padStart(10)}`);
  for (const [key, label] of METRICS) {
    const xs = runs.map((r) => r[key]);
    summary[key] = { run1: xs[0], median: round(median(xs)), min: Math.min(...xs), max: Math.max(...xs) };
    const s = summary[key];
    console.log(`${label.padEnd(44)}${String(s.run1).padStart(10)}${String(s.median).padStart(10)}${String(s.min).padStart(10)}${String(s.max).padStart(10)}`);
  }
  const diffs = diffSnapshots(before, snapshot(folder));
  console.log(`\nsummary: ${JSON.stringify({ node: process.version, runs: RUNS, counts: runs[0].counts, metrics: summary })}`);
  if (diffs.length) {
    console.log(`fixture CHANGED: ${diffs.length} differences, e.g. ${diffs.slice(0, 5).join('; ')}`);
    return 1;
  }
  console.log(`fixture unchanged: ${before.size} files, sizes, mtimes and sha256 identical`);
  return 0;
}

async function main() {
  const [mode, arg] = process.argv.slice(2);
  if (mode === '--run-once') {
    console.log(JSON.stringify(await runOnce(path.resolve(arg))));
    return 0;
  }
  if (mode === '--self-test') {
    const { selfTest } = await import('./self-test.mjs');
    return selfTest({ repo: REPO, benchPath: THIS, spawnRunOnce, snapshot, diffSnapshots });
  }
  if (!mode || mode.startsWith('-')) {
    console.error('usage: node bench.mjs <folder> | --run-once <folder> | --self-test');
    return 2;
  }
  return bench(mode);
}

if (process.argv[1] && path.resolve(process.argv[1]) === THIS) {
  main().then((code) => { process.exitCode = code; }, (err) => { console.error(err.stack ?? String(err)); process.exitCode = 1; });
}
