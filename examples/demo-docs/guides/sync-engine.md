# The sync engine

How two devices come to agree on one library. The decisions behind it are AD-02 and AD-03. It delivers R-002.

## How a sync round works

```mermaid
sequenceDiagram
    participant A as Device A
    participant B as Device B
    A->>B: hello (device id, version summary)
    B->>A: hello (device id, version summary)
    A->>B: changes B has not seen
    B->>A: changes A has not seen
    A->>B: done (new summary)
    B->>A: done (new summary)
```

1. **Hello.** Each side sends a compact summary of what it knows.
2. **Changes.** Each side sends only the photos the other has not seen.
3. **Done.** Both sides update their summary. A round that fails halfway is simply repeated.

### Why rounds are safe to repeat

Applying the same change twice gives the same result. A dropped connection never leaves a library half-updated.

## Version vectors

Each device has a counter. A photo's version is the list of the counters at the time it changed.

```ts
type Vector = Record<string, number>;

function compare(a: Vector, b: Vector): "before" | "after" | "same" | "concurrent" {
  let aAhead = false;
  let bAhead = false;
  for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if ((a[id] ?? 0) > (b[id] ?? 0)) aAhead = true;
    if ((b[id] ?? 0) > (a[id] ?? 0)) bAhead = true;
  }
  if (aAhead && bAhead) return "concurrent";
  if (aAhead) return "after";
  if (bAhead) return "before";
  return "same";
}
```

## Conflicts

Two versions are in conflict when `compare` returns `"concurrent"`: each device changed the photo without having seen the other's change.

| Situation                           | Result                                     |
| ----------------------------------- | ------------------------------------------ |
| One version is after the other      | The later version wins, silently           |
| Both are concurrent edits           | Marked as a conflict, the user chooses     |
| One side deleted, other side edited | The edit wins and the tombstone is dropped |

The review screen for conflicts is R-004 and is not built yet.

## Limits

- A round carries at most 500 changes. Larger libraries sync in several rounds.
- Original files move in 4 MB chunks, so a slow link still shows progress.

Back to [Architecture](../architecture.md).
