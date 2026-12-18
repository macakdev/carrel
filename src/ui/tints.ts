import type { BlockDiff } from "./block-diff.js";

/**
 * Indexes of the top-level children that `blocksOf` counts (non-empty text). Taken before `enhance`
 * runs: it replaces a child by another at the same index, so the indexes stay valid.
 */
export function blockIndexes(article: HTMLElement): number[] {
  const out: number[] = [];
  Array.from(article.children).forEach((el, i) => {
    if ((el.textContent ?? "").trim()) out.push(i);
  });
  return out;
}

const ADDED_OR_CHANGED = ["cs-added", "cs-changed"];

/** Takes every tint, removed line and Before node away. */
export function clearTints(article: HTMLElement): void {
  for (const el of Array.from(article.querySelectorAll("[data-change]"))) {
    if (el.classList.contains("cs-extra")) el.remove();
    else {
      el.removeAttribute("data-change");
      el.classList.remove(...ADDED_OR_CHANGED);
    }
  }
}

/**
 * Tints the blocks of the diff. Text from the stored version is only ever put in with `textContent`
 * (AD-03); nothing stored is inserted as HTML.
 */
export function applyTints(article: HTMLElement, idx: number[], diff: BlockDiff): void {
  clearTints(article);
  if (idx.length !== diff.status.length) return;
  const els = idx.map((i) => article.children[i] as HTMLElement);
  diff.status.forEach((st, k) => {
    const el = els[k];
    if (!el || st === "same") return;
    el.setAttribute("data-change", st);
    el.classList.add(st === "added" ? "cs-added" : "cs-changed");
    const earlier = diff.before[k];
    if (st === "changed" && earlier) {
      const details = document.createElement("details");
      details.className = "cs-before cs-extra";
      details.setAttribute("data-change", "before");
      const summary = document.createElement("summary");
      summary.textContent = "Before";
      const p = document.createElement("p");
      p.textContent = earlier;
      details.append(summary, p);
      el.after(details);
    }
  });
  for (const r of diff.removed) {
    const line = document.createElement("div");
    line.className = "cs-removed cs-extra";
    line.setAttribute("data-change", "removed");
    const label = document.createElement("span");
    label.className = "cs-label";
    label.textContent = "Removed";
    const text = document.createElement("span");
    text.className = "cs-text";
    text.textContent = r.text;
    line.append(label, text);
    const anchor = els[r.at];
    if (anchor) anchor.before(line);
    else article.append(line);
  }
}

/** The tinted blocks and removed lines, in document order. */
export function changeTargets(article: HTMLElement): HTMLElement[] {
  return Array.from(
    article.querySelectorAll<HTMLElement>(
      '[data-change="added"], [data-change="changed"], [data-change="removed"]',
    ),
  );
}
