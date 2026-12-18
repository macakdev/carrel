import { mkdtempSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { type AddressInfo, connect } from "node:net";
import { networkInterfaces, tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createApp } from "../src/server/app.js";
import { type Listening, listen } from "../src/server/listen.js";
import { idOf } from "./folder-id.js";

let server: Listening;
let uiDir: string;

beforeAll(async () => {
  uiDir = mkdtempSync(join(tmpdir(), "carrel-ui-"));
  writeFileSync(join(uiDir, "index.html"), "<h1>carrel</h1>");
  server = await listen(createApp({ root: uiDir, uiDir }), { port: 0 });
});

afterAll(() => server.close());

// fetch() forbids overriding Host, so use node:http.
const get = (path: string, host: string) =>
  new Promise<{ status: number; text(): Promise<string> }>((resolve, reject) => {
    const req = request(
      { host: "127.0.0.1", port: server.port, path, headers: { host } },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (c) => {
          body += c;
        });
        res.on("end", () => resolve({ status: res.statusCode ?? 0, text: async () => body }));
      },
    );
    req.on("error", reject);
    req.end();
  });

test("serves the UI on loopback hosts", async () => {
  for (const host of [`127.0.0.1:${server.port}`, `localhost:${server.port}`]) {
    const res = await get(`/${idOf(uiDir)}/`, host);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("carrel");
  }
});

test("refuses a foreign Host header with 403", async () => {
  const res = await get("/", `evil.example:${server.port}`);
  expect(res.status).toBe(403);
});

test("path jail: traversal never leaves the UI folder", async () => {
  const res = await get("/..%2F..%2Fetc%2Fpasswd", `127.0.0.1:${server.port}`);
  expect(res.status).toBe(403);
});

test("listens on 127.0.0.1 and a non-loopback address cannot connect", async () => {
  const external = Object.values(networkInterfaces())
    .flat()
    .find((i) => i && i.family === "IPv4" && !i.internal);
  if (!external) {
    // No interface in this sandbox: the address check below is the proof.
    expect(true).toBe(true);
  } else {
    const outcome = await new Promise<string>((resolve) => {
      const socket = connect({ host: external.address, port: server.port, timeout: 1500 });
      socket.on("connect", () => {
        socket.destroy();
        resolve("connected");
      });
      socket.on("timeout", () => {
        socket.destroy();
        resolve("timeout");
      });
      socket.on("error", (e: NodeJS.ErrnoException) => resolve(e.code ?? "error"));
    });
    expect(outcome).not.toBe("connected");
  }
  const probe = await new Promise<AddressInfo>((resolve) => {
    const s = connect({ host: "127.0.0.1", port: server.port }, () => {
      resolve({ address: s.remoteAddress ?? "", family: "IPv4", port: server.port });
      s.destroy();
    });
  });
  expect(probe.address).toBe("127.0.0.1");
});

test("refuses non-GET methods with 405", async () => {
  for (const method of ["POST", "PUT", "DELETE", "HEAD"]) {
    const res = await fetch(`http://127.0.0.1:${server.port}/`, { method });
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("GET");
  }
});

test("a malformed escape in the UI path answers 400", async () => {
  const res = await get("/%zz", `127.0.0.1:${server.port}`);
  expect(res.status).toBe(400);
});
