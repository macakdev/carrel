import { useEffect, useState } from "preact/hooks";

const KEY = "carrel-nav-width";
export const NAV_MIN = 200;
export const NAV_MAX = 640;
const NAV_DEFAULT = 280;
const STEP = 16;

export function clampNavWidth(px: number): number {
  return Math.min(NAV_MAX, Math.max(NAV_MIN, Math.round(px)));
}

function read(): number {
  try {
    const v = Number(localStorage.getItem(KEY));
    return v ? clampNavWidth(v) : NAV_DEFAULT;
  } catch {
    return NAV_DEFAULT;
  }
}

/**
 * Drag handle on the right edge of the file tree. The width is the CSS variable `--nav-w` on
 * `.shell` and is remembered in `localStorage`; arrow keys resize it from the keyboard, a double
 * click resets it. It does not exist in the narrow layout, where the tree is an overlay.
 */
export function NavResizer() {
  const [width, setWidth] = useState(read);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    document.documentElement.style.setProperty("--nav-w", `${width}px`);
    try {
      localStorage.setItem(KEY, String(width));
    } catch {
      // private mode: the width just is not remembered
    }
  }, [width]);

  useEffect(() => {
    if (!dragging) return;
    const move = (e: PointerEvent) => setWidth(clampNavWidth(e.clientX));
    const up = () => setDragging(false);
    document.body.classList.add("nav-resizing");
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      document.body.classList.remove("nav-resizing");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [dragging]);

  return (
    // biome-ignore lint/a11y/useSemanticElements: a focusable separator with a value is the ARIA window splitter; <hr> cannot take focus or a value
    <div
      class="nav-resizer"
      data-dragging={dragging ? "" : undefined}
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize the file tree"
      aria-valuemin={NAV_MIN}
      aria-valuemax={NAV_MAX}
      aria-valuenow={width}
      tabIndex={0}
      title="Drag to resize · double-click to reset"
      onPointerDown={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDblClick={() => setWidth(NAV_DEFAULT)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") setWidth((w) => clampNavWidth(w - STEP));
        else if (e.key === "ArrowRight") setWidth((w) => clampNavWidth(w + STEP));
        else return;
        e.preventDefault();
      }}
    />
  );
}
