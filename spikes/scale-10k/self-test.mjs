// --self-test of bench.mjs: generate a small fixture, check the pipeline
// against independent brute-force answers, remove the fixture.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { buildLinkIndex, buildSearch, parseAll, scan, updateOne } from './pipeline.mjs';

const FILES = 300;
const SEED = 7;
const byName = (a, b) => a.localeCompare(b, undefined, { numeric: true });

// Every link target as a reader would resolve it by hand, from the raw text.
function bruteForceSources(root, files, target) {
  const sources = new Set();
  const re = /\[[^\]]*\]\(([^)\s]+)\)/g;
  for (const f of files) {
    if (f === target) continue;
    const text = fs.readFileSync(path.join(root, f), 'utf8');
    for (const m of text.matchAll(re)) {
      const href = m[1];
      if (/^[a-z][a-z0-9+.-]*:/i.test(href)) continue;
      const file = decodeURI(href.split('#')[0]);
      if (!file) continue;
      const dir = path.posix.dirname(f);
      if (path.posix.normalize(path.posix.join(dir === '.' ? '' : dir, file)) === target) sources.add(f);
    }
  }
  return sources;
}

// Folders first, then files, each by name: within every folder the direct
// subfolders appear in name order, then the direct files in name order, and
// nothing deeper follows a direct file of that folder.
function checkOrder(files) {
  const problems = [];
  const fileSeen = new Set();
  const lastFile = new Map();
  const lastSub = new Map();
  for (const f of files) {
    const parts = f.split('/');
    for (let i = 0; i < parts.length - 1; i++) {
      const anc = parts.slice(0, i).join('/');
      if (fileSeen.has(anc)) problems.push(`${f} after a file of '${anc}'`);
      const sub = parts[i];
      const prev = lastSub.get(anc);
      if (prev !== undefined && prev !== sub && byName(prev, sub) > 0) problems.push(`folder ${sub} after ${prev} in '${anc}'`);
      lastSub.set(anc, sub);
    }
    const dir = parts.slice(0, -1).join('/');
    const name = parts[parts.length - 1];
    const prev = lastFile.get(dir);
    if (prev !== undefined && byName(prev, name) > 0) problems.push(`file ${name} after ${prev} in '${dir}'`);
    lastFile.set(dir, name);
    fileSeen.add(dir);
  }
  return problems;
}

export async function selfTest({ repo, spawnRunOnce, snapshot, diffSnapshots }) {
  const dir = path.join(repo, '.cache', 'fixtures', `self-test-${process.pid}`);
  let failed = 0;
  const check = (name, ok, detail = '') => {
    if (ok) console.log(`pass: ${name}`);
    else { failed++; console.log(`FAIL: ${name}${detail ? ` (${detail})` : ''}`); }
  };
  try {
    const gen = spawnSync(process.execPath, [path.join(repo, 'scripts', 'gen-fixture.mjs'), '--files', String(FILES), '--seed', String(SEED), '--out', dir], { encoding: 'utf8' });
    check('generator', gen.status === 0 && gen.stdout.includes(`markdown files: ${FILES}`), gen.stderr.trim());
    if (gen.status !== 0) return 1;
    const before = snapshot(dir);

    const { files } = await scan(dir);
    check('count', files.length === FILES, `${files.length} scanned`);

    const skippedOnDisk = ['.hidden', 'node_modules', '.git'].every((d) => fs.existsSync(path.join(dir, d)));
    const leaked = files.filter((f) => f.split('/').some((s) => s.startsWith('.') || s === 'node_modules') || !/\.(md|markdown)$/i.test(f));
    check('skip rules', skippedOnDisk && leaked.length === 0, skippedOnDisk ? leaked.slice(0, 3).join(', ') : 'fixture has no skipped content');

    const order = checkOrder(files);
    check('sort rules', order.length === 0, order.slice(0, 3).join('; '));

    const { docs } = await parseAll(dir, files);
    const links = buildLinkIndex(docs);
    const [target, sources] = [...links.incoming].sort((a, b) => b[1].size - a[1].size)[0];
    const brute = bruteForceSources(dir, files, target);
    const same = brute.size === sources.size && [...brute].every((s) => sources.has(s));
    check('incoming links', same && brute.size > 0, `${target}: index ${sources.size}, brute force ${brute.size}`);

    const search = buildSearch(docs);
    const doc = docs.get(files[0]);
    const hits = search.search(doc.title, { combineWith: 'AND' }).map((h) => h.id);
    check('search hit', hits.includes(doc.path), `"${doc.title}" -> ${hits.length} hits`);

    const changed = files[files.length - 1];
    const rel = path.posix.relative(path.posix.dirname(changed), target);
    const src = fs.readFileSync(path.join(dir, changed), 'utf8');
    updateOne({ docs, links, search }, changed, `${src}\n## Quokka heading\n\nSee [t](${rel}).\n`);
    const updated = links.incoming.get(target)?.has(changed) && search.search('quokka').some((h) => h.id === changed);
    check('one-file update', updated, changed);

    const run = spawnRunOnce(dir);
    const keys = ['scanMs', 'parseMs', 'linkIndexMs', 'startMs', 'firstDocMs', 'searchBuildMs', 'queryMedianMs', 'queryMaxMs', 'updateOneMs', 'heapMB'];
    check('run-once json', run.counts.files === FILES && keys.every((k) => typeof run[k] === 'number'), JSON.stringify(run.counts));

    const diffs = diffSnapshots(before, snapshot(dir));
    check('read-only', diffs.length === 0, diffs.slice(0, 3).join('; '));
  } finally {
    if (fs.existsSync(path.join(dir, '.carrel-fixture'))) fs.rmSync(dir, { recursive: true, force: true });
    check('cleanup', !fs.existsSync(dir), dir);
  }
  console.log(failed ? `self-test: ${failed} failed` : 'self-test: all passed');
  return failed ? 1 : 0;
}
