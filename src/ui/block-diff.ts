/** Block diff for "changed since last read" (AD-29, AD-35). Own code, no package. */

export type BlockStatus = "same" | "added" | "changed";

export interface BlockDiff {
  /** One entry per block of the new version. */
  status: BlockStatus[];
  /** The earlier text of a changed block, otherwise null. */
  before: (string | null)[];
  /** Deleted blocks; `at` is the index of the new block they precede (blocks.length for the end). */
  removed: { at: number; text: string }[];
}

const MAX_CELLS = 4000 * 4000;

/** The collapsed text of each non-empty top-level child of the server's sanitized HTML. */
export function blocksOf(html: string): string[] {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const out: string[] = [];
  for (const el of Array.from(doc.body.children)) {
    const text = (el.textContent ?? "").replace(/\s+/g, " ").trim();
    if (text) out.push(text);
  }
  return out;
}

/** Matching index pairs of the longest common subsequence of two arrays (exact equality). */
function lcs(a: string[], b: string[]): [number, number][] {
  const n = a.length;
  const m = b.length;
  const w = m + 1;
  const t = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      t[i * w + j] =
        a[i] === b[j]
          ? (t[(i + 1) * w + j + 1] as number) + 1
          : Math.max(t[(i + 1) * w + j] as number, t[i * w + j + 1] as number);
    }
  }
  const pairs: [number, number][] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      pairs.push([i, j]);
      i++;
      j++;
    } else if ((t[(i + 1) * w + j] as number) >= (t[i * w + j + 1] as number)) i++;
    else j++;
  }
  return pairs;
}

export function diffBlocks(before: string[], after: string[]): BlockDiff {
  const status: BlockStatus[] = after.map(() => "same");
  const was: (string | null)[] = after.map(() => null);
  const removed: { at: number; text: string }[] = [];

  let lo = 0;
  while (lo < before.length && lo < after.length && before[lo] === after[lo]) lo++;
  let bEnd = before.length;
  let aEnd = after.length;
  while (bEnd > lo && aEnd > lo && before[bEnd - 1] === after[aEnd - 1]) {
    bEnd--;
    aEnd--;
  }
  const a = before.slice(lo, bEnd);
  const b = after.slice(lo, aEnd);

  const pairs = a.length * b.length > MAX_CELLS ? [] : lcs(a, b);
  pairs.push([a.length, b.length]);

  let pa = 0;
  let pb = 0;
  for (const [ma, mb] of pairs) {
    const oldGap = a.slice(pa, ma);
    const newGap = b.slice(pb, mb);
    const paired = Math.min(oldGap.length, newGap.length);
    for (let k = 0; k < paired; k++) {
      status[lo + pb + k] = "changed";
      was[lo + pb + k] = oldGap[k] as string;
    }
    for (let k = paired; k < newGap.length; k++) status[lo + pb + k] = "added";
    for (let k = paired; k < oldGap.length; k++) {
      removed.push({ at: lo + mb, text: oldGap[k] as string });
    }
    pa = ma + 1;
    pb = mb + 1;
  }
  return { status, before: was, removed };
}

/** Number of added, changed and removed blocks. */
export function countDiff(d: BlockDiff): { added: number; changed: number; removed: number } {
  return {
    added: d.status.filter((s) => s === "added").length,
    changed: d.status.filter((s) => s === "changed").length,
    removed: d.removed.length,
  };
}
