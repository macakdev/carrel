/** The pages connected to `/api/events` for one served folder (R-002, AD-08). */
export interface Session {
  rootHash: string;
  /** Registers a page; returns the function that removes it. */
  add(send: (event: string, data: string) => unknown): () => void;
  count(): number;
  /** Sends a `focus` event to every page; returns how many were asked. */
  focus(): number;
}

export function createSession(rootHash: string): Session {
  const clients = new Set<(event: string, data: string) => unknown>();
  return {
    rootHash,
    add(send) {
      clients.add(send);
      return () => void clients.delete(send);
    },
    count: () => clients.size,
    focus() {
      for (const send of [...clients]) {
        try {
          const r = send("focus", "{}");
          if (r instanceof Promise) r.catch(() => {});
        } catch {
          // a page that cannot be written to is going away
        }
      }
      return clients.size;
    },
  };
}
