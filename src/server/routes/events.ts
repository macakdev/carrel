import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import type { Session } from "../session/session.js";
import type { Watcher } from "../watch/watcher.js";

const HEARTBEAT_MS = 15_000;

/**
 * `GET /api/events`: Server-Sent Events for file changes (R-008). `hello` on connect, then one `change`
 * event per batch with the Markdown paths concerned and whether the set of files or folders changed.
 * The batch reaches the stream after the index has been patched (the index subscribes first).
 */
export function eventsRoute(watcher: Watcher, session?: Session): Hono {
  const app = new Hono();

  app.get("/", (c) =>
    streamSSE(c, async (stream) => {
      await stream.writeSSE({ event: "hello", data: "{}", retry: 1000 });
      const leave = session?.add((event, data) =>
        stream.aborted ? undefined : stream.writeSSE({ event, data }),
      );
      let queue: Promise<unknown> = Promise.resolve();
      const off = watcher.subscribe((batch) => {
        queue = queue
          .then(() =>
            stream.aborted
              ? undefined
              : stream.writeSSE({
                  event: "change",
                  data: JSON.stringify({ paths: batch.paths, tree: batch.tree }),
                }),
          )
          .catch(() => {});
      });
      const beat = setInterval(() => {
        if (!stream.aborted) void stream.write(": ping\n\n").catch(() => {});
      }, HEARTBEAT_MS);
      await new Promise<void>((done) => {
        stream.onAbort(() => {
          off();
          leave?.();
          clearInterval(beat);
          done();
        });
      });
    }),
  );

  return app;
}
