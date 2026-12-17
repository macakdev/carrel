import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { serve } from "@hono/node-server";
import type { Hono } from "hono";

export interface Listening {
  port: number;
  requestedPort: number;
  close(): Promise<void>;
}

const HOST = "127.0.0.1";
const TRIES = 20;

function tryListen(app: Hono, port: number): Promise<{ port: number; close(): Promise<void> }> {
  return new Promise((resolve, reject) => {
    const server = serve({ fetch: app.fetch, port, hostname: HOST }, (info: AddressInfo) => {
      server.off("error", reject);
      resolve({
        port: info.port,
        close: () =>
          new Promise<void>((done) => {
            server.close(() => done());
            (server as Server).closeAllConnections();
          }),
      });
    });
    server.once("error", reject);
  });
}

export async function listen(app: Hono, opts: { port: number }): Promise<Listening> {
  const requestedPort = opts.port;
  const last = requestedPort === 0 ? 0 : requestedPort + TRIES - 1;
  for (let port = requestedPort; port <= last; port++) {
    try {
      const s = await tryListen(app, port);
      return { port: s.port, requestedPort, close: s.close };
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "EADDRINUSE") throw err;
    }
  }
  throw new Error(`no free port from ${requestedPort} to ${last}`);
}
