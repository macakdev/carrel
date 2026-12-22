#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { version } from "../core/version.js";
import { createApp } from "../server/app.js";
import { listen } from "../server/listen.js";
import { createRoots } from "../server/roots.js";
import { removeLock, stateDir, writeLock } from "../server/session/lock.js";
import { watchRequests, writeRequest } from "../server/session/requests.js";
import { createSession } from "../server/session/session.js";
import { makeOpener } from "./opener.js";
import { findLive, type LiveServer, sendFocus, waitForFolders } from "./reuse.js";

export interface Io {
  out(line: string): void;
  err(line: string): void;
  cwd: string;
}

export interface RunResult {
  code: number;
  /** Set when a server is running; the caller closes it. */
  close?: () => Promise<void>;
  /** Resolves when a page asked the server to stop; the caller then closes it. */
  stopped?: Promise<void>;
}

const HELP = `Usage: carrel [folder...] [--no-open] [--port <n>]

Serves folders of Markdown on 127.0.0.1 and opens them in the browser.
A second run reuses the running server, adds its folders to it and opens no new tab while a page is connected.
  folder      folders to serve (default: current directory)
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
  const requested = positionals.length > 0 ? positionals : ["."];
  const folders: string[] = [];
  for (const arg of requested) {
    const folder = resolve(io.cwd, arg);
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
    folders.push(await realpath(folder));
  }

  const port = values.port === undefined ? 4747 : Number(values.port);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    io.err(`carrel: invalid port: ${values.port}`);
    return { code: 1 };
  }

  const opener = makeOpener(env, values["no-open"] === true);
  const dir = stateDir(env);
  const names = (paths: string[]): string => paths.map((p) => basename(p) || p).join(", ");

  const live = await findLive(dir);
  if (live) {
    const missing = folders.filter((f) => !live.folders.includes(f));
    let state: LiveServer = live;
    if (missing.length > 0) {
      try {
        for (const f of missing) writeRequest(dir, f);
      } catch (e) {
        io.err(`carrel: cannot hand the folder to the running server: ${(e as Error).message}`);
        return { code: 1 };
      }
      const now = await waitForFolders(live, missing);
      if (!now) {
        io.err(`carrel: the running server at ${live.url} did not add ${names(missing)}`);
        return { code: 1 };
      }
      state = now;
    }
    const firstId = state.ids.get(folders[0] as string);
    const serverFirst = [...state.ids.values()][0];
    const target =
      firstId && firstId !== serverFirst ? `${live.url}${encodeURIComponent(firstId)}/` : live.url;
    if (live.clients > 0 && (await sendFocus(live)) > 0) {
      io.out(
        missing.length > 0
          ? `carrel: added ${names(missing)} to ${live.url} (switch to the tab marked ● in your browser)`
          : `carrel: already open at ${live.url} (switch to the tab marked ● in your browser)`,
      );
    } else {
      io.out(`carrel: serving ${names(folders)} at ${live.url}`);
      opener(target);
    }
    return { code: 0 };
  }

  const uiDir = fileURLToPath(new URL("../ui", import.meta.url));
  const roots = createRoots();
  const session = createSession();
  let requestStop = () => {};
  const stopped = new Promise<void>((done) => {
    requestStop = done;
  });
  let server: Awaited<ReturnType<typeof listen>>;
  let stopRequests: (() => Promise<void>) | undefined;
  try {
    for (const f of folders) roots.add(f);
    // The first folder is opened before listening, so the first document is as fast as with one folder.
    const first = roots.list()[0];
    if (first) await roots.open(first.id);
    server = await listen(createApp({ roots, uiDir, session, stop: () => requestStop() }), {
      port,
    });
  } catch (e) {
    await roots.close();
    io.err(`carrel: ${(e as Error).message}`);
    return { code: 1 };
  }
  if (server.requestedPort !== 0 && server.port !== server.requestedPort) {
    io.out(`carrel: port ${server.requestedPort} is busy, using ${server.port}`);
  }
  const url = `http://127.0.0.1:${server.port}/`;
  io.out(`carrel: serving ${names(folders)} at ${url}`);
  try {
    writeLock(dir, { pid: process.pid, port: server.port });
    stopRequests = watchRequests(dir, (path) => {
      try {
        roots.add(path);
        session.focus();
      } catch {
        // a folder that vanished since the request was written
      }
    });
  } catch {
    // no lock: repeat runs open a tab as before
  }
  opener(url);
  return {
    code: 0,
    stopped,
    close: async () => {
      removeLock(dir);
      await stopRequests?.();
      await server.close();
      await roots.close();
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
    void result.stopped?.then(() => {
      console.log("carrel: stopped from the browser");
      stop();
    });
  } else {
    process.exitCode = result.code;
  }
}
