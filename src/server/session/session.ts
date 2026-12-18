/** The pages connected to `/api/events` for one served folder (R-002, AD-08). */
export interface Session {
  /** Registers a page; returns the function that removes it. */
  add(send: (event: string, data: string) => unknown): () => void;
  count(): number;
  /** Sends a `focus` event to every page; returns how many were asked. */
  focus(): number;
  /** Sends one event to every page. */
  broadcast(event: string, data?: string): number;
}

export function createSession(): Session {
  const clients = new Set<(event: string, data: string) => unknown>();
  return {
    add(send) {
      clients.add(send);
      return () => void clients.delete(send);
    },
    count: () => clients.size,
    focus() {
      return this.broadcast("focus");
    },
    broadcast(event, data = "{}") {
      for (const send of [...clients]) {
        try {
          const r = send(event, data);
          if (r instanceof Promise) r.catch(() => {});
        } catch {
          // a page that cannot be written to is going away
        }
      }
      return clients.size;
    },
  };
}
