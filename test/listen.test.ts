import { createServer, type Server } from "node:net";
import { expect, test } from "vitest";
import { createApp } from "../src/server/app.js";
import { listen } from "../src/server/listen.js";

function hold(): Promise<{ server: Server; port: number }> {
  return new Promise((resolve) => {
    const server = createServer();
    server.listen(0, "127.0.0.1", () => {
      resolve({ server, port: (server.address() as { port: number }).port });
    });
  });
}

test("a busy port moves to the next free port and leaves the holder alone", async () => {
  const holder = await hold();
  let connections = 0;
  holder.server.on("connection", () => connections++);
  const app = createApp({ root: ".", uiDir: "." });
  const s = await listen(app, { port: holder.port });
  try {
    expect(s.requestedPort).toBe(holder.port);
    expect(s.port).toBeGreaterThan(holder.port);
    expect(s.port).toBeLessThan(holder.port + 20);
    expect(connections).toBe(0);
    expect(holder.server.listening).toBe(true);
  } finally {
    await s.close();
    holder.server.close();
  }
});
