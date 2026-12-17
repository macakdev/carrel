#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { version } from "../core/version.js";
import { createApp } from "../server/app.js";
import { listen } from "../server/listen.js";
import { removeLock, rootHash, stateDir, writeLock } from "../server/session/lock.js";
import { createSession } from "../server/session/session.js";
import { createWatcher } from "../server/watch/watcher.js";
import { makeOpener } from "./opener.js";
import { findLive, sendFocus } from "./reuse.js";

export interface Io {
  out(line: string): void;
  err(line: string): void;
  cwd: string;
}

export interface RunResult {
  code: number;
  /** Set when a server is running; the caller closes it. */
  close?: () => Promise<void>;
}

const HELP = `Usage: carrel [folder] [--no-open] [--port <n>]

Serves a folder of Markdown on 127.0.0.1 and opens it in the browser.
A second run for the same folder reuses the running server and opens no new tab while a page is connected.
  folder      folder to serve (default: current directory)
  --no-open   do not open the browser
  --port <n>  preferred port (default 4747; the next free one is used when busy)
  --version   print the version
  --help      print this help`;

const options = {
  "no-open": { type: "boolean" },
  port: { type: "string" },
  version: { type: "boolean" },
  help: { type: "boolean" },
} as const;

const parse = (args: string[]) => parseArgs({ args, options, allowPositionals: true });

export async function run(
  argv: string[],
  env: Record<string, string | undefined>,
  io: Io,
): Promise<RunResult> {
  let parsed: ReturnType<typeof parse>;
  try {
    parsed = parse(argv);
  } catch (e) {
    io.err(`carrel: ${(e as Error).message.split("\n")[0]}`);
    return { code: 1 };
  }
  const { values, positionals } = parsed;
  if (values.version) {
    io.out(version);
    return { code: 0 };
  }
  if (values.help) {
    io.out(HELP);
    return { code: 0 };
  }
  if (positionals.length > 1) {
    io.err("carrel: only one folder can be served");
    return { code: 1 };
  }

  const folder = resolve(io.cwd, positionals[0] ?? ".");
  let info: Awaited<ReturnType<typeof stat>>;
  try {
    info = await stat(folder);
  } catch {
    io.err(`carrel: folder not found: ${folder}`);
    return { code: 1 };
  }
  if (!info.isDirectory()) {
    io.err(`carrel: not a folder: ${folder}`);
    return { code: 1 };
  }

  const port = values.port === undefined ? 4747 : Number(values.port);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    io.err(`carrel: invalid port: ${values.port}`);
    return { code: 1 };
  }

  const opener = makeOpener(env, values["no-open"] === true);
  const real = await realpath(folder);
  const hash = rootHash(real);
  const dir = stateDir(env);

  const live = await findLive(dir, hash);
  if (live) {
    if (live.clients > 0 && (await sendFocus(live)) > 0) {
      io.out(`carrel: already open at ${live.url} (switch to the tab marked ● in your browser)`);
    } else {
      io.out(`carrel: serving ${folder} at ${live.url}`);
      opener(live.url);
    }
    return { code: 0 };
  }

  const uiDir = fileURLToPath(new URL("../ui", import.meta.url));
  const watcher = createWatcher(folder);
  const session = createSession(hash);
  let server: Awaited<ReturnType<typeof listen>>;
  try {
    await watcher.ready;
    server = await listen(createApp({ root: folder, uiDir, watcher, session }), { port });
  } catch (e) {
    await watcher.close();
    io.err(`carrel: ${(e as Error).message}`);
    return { code: 1 };
  }
  if (server.requestedPort !== 0 && server.port !== server.requestedPort) {
    io.out(`carrel: port ${server.requestedPort} is busy, using ${server.port}`);
  }
  const url = `http://127.0.0.1:${server.port}/`;
  io.out(`carrel: serving ${folder} at ${url}`);
  try {
    writeLock(dir, { pid: process.pid, port: server.port, rootHash: hash });
  } catch {
    // no lock: repeat runs open a tab as before
  }
  opener(url);
  return {
    code: 0,
    close: async () => {
      removeLock(dir, hash);
      await server.close();
      await watcher.close();
    },
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  const result = await run(process.argv.slice(2), process.env, {
    out: (l) => console.log(l),
    err: (l) => console.error(l),
    cwd: process.cwd(),
  });
  if (result.close) {
    const close = result.close;
    const stop = () => void close().then(() => process.exit(0));
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
  } else {
    process.exitCode = result.code;
  }
}
