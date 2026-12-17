export type Theme = "light" | "dark";

const KEY = "carrel-theme";

/** The theme on `<html>`; the inline script in index.html sets it before first paint. */
export function getTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

export function setTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // storage unavailable: the choice lasts for this session only
  }
}

/** Calls `cb` whenever the theme attribute changes. Returns an unsubscribe function. */
export function onTheme(cb: (theme: Theme) => void): () => void {
  const observer = new MutationObserver(() => cb(getTheme()));
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}
