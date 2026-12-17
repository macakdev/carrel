#!/usr/bin/env node
// Throwaway prototype for the spike-tab-reuse change (AD-08: per-root server + SSE focus event).
// node:* built-ins only, no dependency, listens on 127.0.0.1 only, writes nothing into the root.
// Not product code: the tab-reuse change writes its own server on Hono. Findings: RESULT.md.
import http from 'node:http';
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { APPS, raiseScript } from './raise.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOST = '127.0.0.1';
const PORT_BASE = 47000;
const PROBES = 5;
const ATTEMPTS = ['focus', 'name', 'osascript'];
const OPENERS = ['open', 'log'];

const USAGE = `usage: node spikes/tab-reuse/carrel-spike.mjs [root] [options]

  First run for a root starts its server on 127.0.0.1 and opens the page once.
  A repeat run for the same root finds that server; with a page connected it
  tries the chosen attempt instead of opening a second tab.

options:
  --browser chrome|safari|arc   browser to open (open -a) and to target with osascript
  --attempt focus|name|osascript
                                focus (default): SSE focus event, page calls window.focus()
                                name: open a trampoline that targets window.name (one opener call)
                                osascript: AppleScript selects the tab and activates the app
  --opener open|log             open (default) runs macOS open; log only prints the URL
  --port <n>                    use this port instead of the one derived from the root
  --print-script                print the osascript for --browser and exit
  --self-test                   headless check with a stub opener and an in-process client
  -h, --help                    this text`;

export function rootId(root) {
  return createHash('sha1').update(realpathSync(root)).digest('hex').slice(0, 8);
}

export function portFor(root) {
  return PORT_BASE + (parseInt(rootId(root), 16) % 1000);
}

export const urlFor = (port) => `http://${HOST}:${port}/`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function template(name, id) {
  return readFileSync(path.join(HERE, name), 'utf8').replaceAll('__CARREL_ID__', id);
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > limit) reject(new Error('too large'));
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

// Per-root server: the page, an SSE stream, hello (identity + connected pages), focus and report.
export function startServer(root, { port = 0, reportWaitMs = 2000, log = () => {} } = {}) {
  const real = realpathSync(root);
  const id = rootId(real);
  const pageHtml = template('page.html', id);
  const trampolineHtml = template('trampoline.html', id);
  const clients = new Map();
  let seq = 0;
  let waiters = [];

  const hello = () => {
    const list = [...clients.values()];
    return {
      root: real,
      id,
      clients: list.length,
      pages: new Set(list.map((c) => c.page)).size,
      vias: [...new Set(list.map((c) => c.via))],
    };
  };

  const send = (res, status, type, body) => {
    res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
    res.end(body);
  };
  const json = (res, status, obj) => send(res, status, 'application/json', JSON.stringify(obj));

  const broadcast = (event, data) => {
    for (const c of clients.values()) c.res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    return clients.size;
  };

  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', `http://${HOST}`);
    const route = `${req.method} ${url.pathname}`;

    if (route === 'GET /') return send(res, 200, 'text/html; charset=utf-8', pageHtml);
    if (route === 'GET /__spike/trampoline') return send(res, 200, 'text/html; charset=utf-8', trampolineHtml);
    if (route === 'GET /__spike/hello') return json(res, 200, hello());

    if (route === 'GET /__spike/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
      const key = ++seq;
      const client = {
        res,
        via: url.searchParams.get('via') || 'open',
        page: url.searchParams.get('page') || `c${key}`,
        timer: setInterval(() => res.write(': ping\n\n'), 15000),
      };
      clients.set(key, client);
      res.write(`retry: 1000\nevent: hello\ndata: ${JSON.stringify({ id, client: key })}\n\n`);
      log(`page connected: via=${client.via} page=${client.page} (${clients.size} connected)`);
      req.on('close', () => {
        clearInterval(client.timer);
        clients.delete(key);
        log(`page left: via=${client.via} page=${client.page} (${clients.size} connected)`);
      });
      return;
    }

    if (route === 'POST /__spike/focus') {
      const attempt = url.searchParams.get('attempt') || 'focus';
      const started = Date.now();
      const sent = broadcast('focus', { attempt, at: started });
      if (sent === 0) return json(res, 200, { clients: 0, report: null, ms: 0 });
      let timer;
      const finish = (report) => {
        clearTimeout(timer);
        waiters = waiters.filter((w) => w !== finish);
        json(res, 200, { clients: sent, report, ms: Date.now() - started });
      };
      timer = setTimeout(() => finish(null), reportWaitMs);
      waiters.push(finish);
      return;
    }

    if (route === 'POST /__spike/report') {
      readBody(req).then(
        (body) => {
          let report;
          try {
            report = JSON.parse(body);
          } catch {
            return json(res, 400, { error: 'bad json' });
          }
          log(`report: ${JSON.stringify(report)}`);
          const pending = waiters;
          waiters = [];
          for (const w of pending) w(report);
          res.writeHead(204);
          res.end();
        },
        () => json(res, 413, { error: 'too large' }),
      );
      return;
    }

    json(res, 404, { error: 'not found' });
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, HOST, () => {
      server.off('error', reject);
      const actual = server.address().port;
      resolve({
        port: actual,
        url: urlFor(actual),
        id,
        root: real,
        hello,
        close: () =>
          new Promise((done) => {
            for (const c of clients.values()) clearInterval(c.timer);
            server.closeAllConnections();
            server.close(() => done());
          }),
      });
    });
  });
}

function request(port, method, pathname, { body, timeoutMs = 1000 } = {}) {
  return new Promise((resolve) => {
    const headers = body === undefined ? {} : { 'content-type': 'application/json' };
    const req = http.request({ host: HOST, port, method, path: pathname, headers, timeout: timeoutMs }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (d) => (text += d));
      res.on('end', () => {
        let data = null;
        try {
          data = JSON.parse(text);
        } catch {}
        resolve({ ok: true, status: res.statusCode, json: data });
      });
    });
    req.on('timeout', () => req.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })));
    req.on('error', (err) => resolve({ ok: false, error: err.code || err.message }));
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}

// Probe the root's ports: our server answers hello with our root; a refused port is free.
async function findServer(real, ports) {
  let free = null;
  for (const port of ports) {
    const r = await request(port, 'GET', '/__spike/hello', { timeoutMs: 800 });
    if (!r.ok) {
      if (free === null && r.error === 'ECONNREFUSED') free = port;
      continue;
    }
    if (r.json && r.json.root === real) return { found: port, hello: r.json, free };
  }
  return { found: null, hello: null, free };
}

// raise: the page went from not in front to visible and focused; update only: it reacted but
// stayed behind; nothing: no report came back.
export function classify(before, after) {
  if (!after) return 'nothing';
  const front = (s) => s.hasFocus === true && s.visibility === 'visible';
  if (before && front(before)) return 'inconclusive (page was already in front)';
  return front(after) ? 'raise' : 'update only';
}

async function focusEvent(port, attempt, reportWaitMs) {
  const r = await request(port, 'POST', `/__spike/focus?attempt=${attempt}`, { timeoutMs: reportWaitMs + 3000 });
  return { report: r.json?.report ?? null, ms: r.json?.ms ?? null };
}

// One CLI run. Starts the server only when none answers for this root (it then stays up).
export async function run(root, opts = {}) {
  const { attempt = 'focus', opener, out = console.log, reportWaitMs = 2000 } = opts;
  const real = realpathSync(root);
  const base = opts.port ?? portFor(real);
  const ports = opts.port != null ? [base] : Array.from({ length: PROBES }, (_, i) => base + i);
  const { found, hello, free } = await findServer(real, ports);

  if (found === null) {
    if (free === null) {
      out(`error: no free port among ${ports.join(', ')}; pass --port <n>`);
      return { code: 2 };
    }
    const server = await startServer(real, { port: free, reportWaitMs, log: opts.serverLog ?? out });
    out(`serving ${real} at ${server.url} (root id ${server.id})`);
    opener(server.url);
    return { code: 0, server, url: server.url };
  }

  const url = urlFor(found);
  if (hello.clients === 0) {
    out(`server running at ${url}, no page connected: opening it`);
    opener(url);
    return { code: 0, url };
  }

  out(`already open: ${url} (${hello.pages} page${hello.pages === 1 ? '' : 's'} connected)`);

  if (attempt === 'focus') {
    const { report, ms } = await focusEvent(found, 'focus', reportWaitMs);
    const result = classify(report?.before, report?.after);
    out(`focus: ${result} (round trip ${ms ?? '-'} ms)`);
    out(`report: ${JSON.stringify(report)}`);
    return { code: 0, url, result, report, roundTripMs: ms };
  }

  if (attempt === 'name') {
    // By nature one opener call: the trampoline asks the browser for the tab named carrel-<id>.
    const trampoline = `${url}__spike/trampoline`;
    out(`name: opening the trampoline (one opener call): ${trampoline}`);
    opener(trampoline);
    await sleep(opts.waitMs ?? 2000);
    const after = (await request(found, 'GET', '/__spike/hello')).json;
    let result = 'nothing';
    if (after && after.pages > 1) result = 'new tab';
    else if (after && after.pages === 1 && after.vias.includes('name')) result = 'reused';
    out(`name: ${result} (pages ${after?.pages ?? '?'}, via ${after?.vias?.join(',') ?? '?'})`);
    return { code: 0, url, result };
  }

  if (attempt === 'osascript') {
    const osascript = opts.osascript ?? runOsascript;
    const probe = await focusEvent(found, 'probe', reportWaitMs);
    const r = osascript(raiseScript(opts.browser, url));
    out(`osascript: exit ${r.status} ${String(r.stdout).trim()} ${String(r.stderr ?? '').trim()}`.trimEnd());
    await sleep(opts.settleMs ?? 500);
    const checked = await focusEvent(found, 'check', reportWaitMs);
    const result = r.status === 0 ? classify(probe.report?.before, checked.report?.after) : 'nothing';
    out(`osascript: ${result}`);
    out(`report: ${JSON.stringify({ before: probe.report?.before ?? null, after: checked.report?.after ?? null })}`);
    return { code: 0, url, result, osascriptStatus: r.status };
  }

  out(`error: unknown attempt "${attempt}"`);
  return { code: 2 };
}

function runOsascript(script) {
  const r = spawnSync('osascript', ['-e', script], { encoding: 'utf8' });
  return { status: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr ?? (r.error ? r.error.message : '') };
}

function makeOpener(kind, browser, out) {
  if (kind === 'log') return (url) => out(`opener: ${url}`);
  return (url) => {
    out(`opener: ${url}`);
    const args = browser ? ['-a', APPS[browser], url] : [url];
    spawn('open', args, { stdio: 'ignore', detached: true }).unref();
  };
}

// ---- self-test: stub opener, in-process SSE clients over http.get, ephemeral port ----

function freePort() {
  return new Promise((resolve, reject) => {
    const s = http.createServer();
    s.once('error', reject);
    s.listen(0, HOST, () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

async function waitFor(cond, timeoutMs = 2000) {
  const end = Date.now() + timeoutMs;
  while (!cond()) {
    if (Date.now() > end) return false;
    await sleep(20);
  }
  return true;
}

function parseEvent(block) {
  let event = 'message';
  let data = '';
  for (const line of block.split('\n')) {
    if (line.startsWith('event: ')) event = line.slice(7);
    else if (line.startsWith('data: ')) data += line.slice(6);
  }
  return data ? { event, data: JSON.parse(data) } : null;
}

// A fake page: connects over SSE and answers every focus event as if the tab came to the front.
function connectClient(port, via, page) {
  return new Promise((resolve, reject) => {
    const events = [];
    const req = http.get({ host: HOST, port, path: `/__spike/events?via=${via}&page=${page}` }, (res) => {
      res.setEncoding('utf8');
      let buf = '';
      const client = { events, close: () => req.destroy() };
      res.on('data', (chunk) => {
        buf += chunk;
        let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const ev = parseEvent(buf.slice(0, i));
          buf = buf.slice(i + 2);
          if (!ev) continue;
          events.push(ev.event);
          if (ev.event === 'hello') resolve(client);
          if (ev.event === 'focus') {
            request(port, 'POST', '/__spike/report', {
              body: {
                page,
                via,
                attempt: ev.data.attempt,
                before: { hasFocus: false, visibility: 'hidden' },
                after: { hasFocus: true, visibility: 'visible' },
                fake: true,
              },
            });
          }
        }
      });
      res.on('error', () => {});
    });
    req.on('error', reject);
  });
}

async function selfTest() {
  const t0 = Date.now();
  const root = HERE;
  const quiet = () => {};
  const failures = [];
  const check = (name, ok, detail) => {
    if (ok) console.log(`pass: ${name}`);
    else {
      console.log(`FAIL: ${name}: ${JSON.stringify(detail)}`);
      failures.push(name);
    }
  };
  let calls = [];
  const opener = (url) => calls.push(url);
  const clients = [];
  let server = null;
  let roundTrip = null;

  try {
    const port = await freePort();

    calls = [];
    const r1 = await run(root, { port, opener, out: quiet, serverLog: quiet });
    server = r1.server ?? null;
    check('first run starts the server and calls the opener once', r1.code === 0 && server && calls.length === 1 && calls[0] === server.url, { r1: r1.code, calls });

    calls = [];
    const r2 = await run(root, { port, opener, out: quiet });
    check('run with no page connected calls the opener exactly once', r2.code === 0 && !r2.server && calls.length === 1, { r2: r2.code, calls });

    const a = await connectClient(port, 'open', 'pA');
    clients.push(a);
    calls = [];
    const lines = [];
    const r3 = await run(root, { port, opener, out: (l) => lines.push(l) });
    roundTrip = r3.roundTripMs;
    check(
      'repeat run with a connected page: focus event sent, "already open", zero opener calls, exit 0',
      r3.code === 0 && calls.length === 0 && lines.some((l) => l.startsWith('already open:')) && a.events.includes('focus') && r3.result === 'raise',
      { r3: r3.code, calls, lines, events: a.events },
    );

    a.close();
    await waitFor(() => server.hello().clients === 0);
    calls = [];
    const r4 = await run(root, { port, opener, out: quiet });
    check('after the page left, a run calls the opener exactly once', r4.code === 0 && calls.length === 1, { r4: r4.code, calls });

    // name attempt: the trampoline makes the named page reload with via=name, so the old
    // connection is replaced and one page stays connected.
    const b = await connectClient(port, 'open', 'pB');
    clients.push(b);
    calls = [];
    const r5 = await run(root, {
      port,
      attempt: 'name',
      waitMs: 300,
      out: quiet,
      opener: (url) => {
        calls.push(url);
        b.close();
        connectClient(port, 'name', 'pC').then((c) => clients.push(c));
      },
    });
    check('name attempt, named tab reused: "name: reused", one opener call to the trampoline', r5.result === 'reused' && calls.length === 1 && calls[0].endsWith('/__spike/trampoline'), { r5: r5.result, calls });

    calls = [];
    const r6 = await run(root, {
      port,
      attempt: 'name',
      waitMs: 300,
      out: quiet,
      opener: (url) => {
        calls.push(url);
        connectClient(port, 'name', 'pD').then((c) => clients.push(c));
      },
    });
    check('name attempt, browser opened a second page: "name: new tab"', r6.result === 'new tab' && calls.length === 1, { r6: r6.result, calls });

    // osascript attempt with a stub osascript: no opener call, the script targets this server.
    calls = [];
    const scripts = [];
    const r7 = await run(root, {
      port,
      attempt: 'osascript',
      browser: 'safari',
      settleMs: 0,
      out: quiet,
      opener,
      osascript: (s) => {
        scripts.push(s);
        return { status: 0, stdout: 'raised: Safari tab', stderr: '' };
      },
    });
    check('osascript attempt: script run once for this URL, zero opener calls', r7.code === 0 && calls.length === 0 && scripts.length === 1 && scripts[0].includes(server.url) && r7.result === 'raise', { r7, calls });

    for (const name of Object.keys(APPS)) {
      const s = raiseScript(name, server.url);
      check(`raise script for ${name} targets ${APPS[name]} and the page URL`, s.includes(`tell application "${APPS[name]}"`) && s.includes(server.url), s);
    }
  } catch (err) {
    check('self-test ran without an exception', false, err.stack);
  } finally {
    for (const c of clients) c.close();
    await server?.close();
  }

  console.log(`elapsed: ${Date.now() - t0} ms; focus round trip: ${roundTrip ?? '-'} ms`);
  console.log(failures.length ? `self-test: ${failures.length} failed` : 'self-test: all passed');
  return failures.length ? 1 : 0;
}

async function main(argv) {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        browser: { type: 'string' },
        attempt: { type: 'string', default: 'focus' },
        opener: { type: 'string', default: 'open' },
        port: { type: 'string' },
        'print-script': { type: 'boolean' },
        'self-test': { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
      },
    });
  } catch (err) {
    console.error(`${err.message}\n\n${USAGE}`);
    return 2;
  }
  const { values: v, positionals } = parsed;
  if (v.help) {
    console.log(USAGE);
    return 0;
  }
  if (v['self-test']) return selfTest();

  const fail = (message) => {
    console.error(`error: ${message}\n\n${USAGE}`);
    return 2;
  };
  if (v.browser !== undefined && !(v.browser in APPS)) return fail(`unknown browser "${v.browser}"`);
  if (!ATTEMPTS.includes(v.attempt)) return fail(`unknown attempt "${v.attempt}"`);
  if (!OPENERS.includes(v.opener)) return fail(`unknown opener "${v.opener}"`);
  const port = v.port === undefined ? undefined : Number(v.port);
  if (port !== undefined && !(Number.isInteger(port) && port > 0 && port < 65536)) return fail(`bad port "${v.port}"`);
  const root = positionals[0] ?? '.';

  if (v['print-script']) {
    if (!v.browser) return fail('--print-script needs --browser');
    console.log(raiseScript(v.browser, urlFor(port ?? portFor(root))));
    return 0;
  }
  if (v.attempt === 'osascript' && !v.browser) return fail('--attempt osascript needs --browser');

  const result = await run(root, {
    attempt: v.attempt,
    browser: v.browser,
    port,
    opener: makeOpener(v.opener, v.browser, console.log),
  });
  if (result.server) {
    console.log('server stays up for repeat runs; Ctrl-C stops it');
    return null;
  }
  return result.code;
}

const invoked = process.argv[1] ? realpathSync(process.argv[1]) : '';
if (invoked === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (code) => {
      if (code !== null) process.exit(code);
    },
    (err) => {
      console.error(`error: ${err.message}`);
      process.exit(1);
    },
  );
}
