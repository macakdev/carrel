# Tasks

## 1. Folded layout

- [x] 1.1 In `src/ui/shell.css` add the `max-width: 799.98px` rules: one-column grid, `nav` and `aside` as fixed overlays hidden unless open, scrim, header buttons (hidden at 800 px and above). Verify with `pnpm run check` and the screenshots in 3.1.
- [x] 1.2 In `src/ui/Shell.tsx` add the "Files" and "On this page" buttons (`aria-expanded`; the outline button only when the document has headings) and the `open` state. Verify with the e2e in 3.1.

## 2. Overlay behavior

- [x] 2.1 Close on Escape (focus back to the button), scrim click, the same button and link clicks inside a panel; reset on widening through `matchMedia`; move focus into an opened panel. Verify with a Vitest-free e2e step in 3.1 (keyboard-only open, Escape, choose a file).

## 3. Tests and evidence

- [x] 3.1 Add `e2e/narrow-layout.spec.ts`: at 799 px panels folded and buttons visible, at 800 px three zones, widening restores panels and drops an open overlay, Escape and file choice close, screenshots `e2e/screenshots/narrow-layout-799.png`, `-800.png` and `-overlay.png`. Verify `pnpm exec playwright test e2e/narrow-layout.spec.ts` passes in a check slot.
- [x] 3.2 Confirm the existing e2e specs at 1440 px still pass and `e2e/fixtures/` is unchanged. Verify with `pnpm run ci`.
