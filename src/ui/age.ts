/** "updated 3 min ago": the age of a file from its mtime (ms) at `now` (ms). */
export function ageLabel(mtime: number, now: number): string {
  const s = Math.max(0, Math.round((now - mtime) / 1000));
  if (s < 60) return "just now";
  const unit = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"} ago`;
  const min = Math.floor(s / 60);
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return unit(h, "hour");
  const d = Math.floor(h / 24);
  if (d < 30) return unit(d, "day");
  const mo = Math.floor(d / 30);
  if (mo < 12) return unit(mo, "month");
  return unit(Math.floor(d / 365) || 1, "year");
}
