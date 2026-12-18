import { ageLabel } from "./age.js";

export interface ChangeCounts {
  added: number;
  changed: number;
  removed: number;
}

/** The summary bar of a doc changed since it was last read (AD-35, board Reader.Changed). */
export function ChangedBar({
  counts,
  since,
  now,
  onNext,
  onRead,
}: {
  counts: ChangeCounts;
  /** When the version being compared against was read (ms). */
  since: number;
  now: number;
  onNext: () => void;
  onRead: () => void;
}) {
  const total = counts.added + counts.changed + counts.removed;
  return (
    <div class="changed-bar" role="status" data-testid="changed-bar">
      <strong>
        {total} {total === 1 ? "change" : "changes"} since you read it
      </strong>
      <span class="changed-age">{ageLabel(since, now)}</span>
      {counts.added > 0 && <span class="chip chip-added">{counts.added} added</span>}
      {counts.changed > 0 && <span class="chip chip-changed">{counts.changed} changed</span>}
      {counts.removed > 0 && <span class="chip chip-removed">{counts.removed} removed</span>}
      <span class="changed-actions">
        <button type="button" class="changed-next" onClick={onNext}>
          Next change ↓
        </button>
        <button type="button" class="changed-read" onClick={onRead}>
          Mark as read
        </button>
      </span>
    </div>
  );
}
