# Tasks

Per-task check: `pnpm run check` (ship.ci_task) plus the command named in the task. Full `pnpm run ci` once after the last task. Line ranges are hints. The worktree may need `pnpm install --frozen-lockfile` first.

## 1. Theme attribute

- [x] 1.1 `src/ui/index.html`: add the inline pre-paint script in `<head>` (design decision 2). Create `src/ui/theme.ts` (`getTheme`, `setTheme`, `onTheme`). Check: `pnpm run check`.
- [x] 1.2 `src/ui/doc.css` (`:root` line 1-23, `@media` block 25-48) and `src/ui/shell.css` (`:root` 1-12, `@media` 15-27, `.banner` dark block about 375-382): replace each `@media (prefers-color-scheme: dark)` by `:root[data-theme="dark"]`, set `color-scheme` per theme. Check: `pnpm run check`.
- [x] 1.3 `src/ui/rich.ts` (`systemDark` about 121, `watchTheme` about 171-185): use `getTheme` and `onTheme`. Check: `pnpm run check`.

## 2. Toggle

- [x] 2.1 `src/ui/Shell.tsx` (`Shell`, header about 100-140): add the toggle button after the live indicator, icons inline, state from `getTheme`; style `.theme-toggle` in `src/ui/shell.css` (right-aligned, 2.25rem, focus ring, kept in the narrow layout where `.outline-button` uses `margin-left: auto` about 270-280). Check: `pnpm run check`, then `pnpm run build` in a slot.

## 3. Tests

- [x] 3.1 `test/theme.test.ts` (line 41): read the dark map from `:root[data-theme="dark"]`; assert no `prefers-color-scheme` remains in `doc.css` and `shell.css`. Check: `pnpm run check`.
- [x] 3.2 `e2e/render-rich.spec.ts` (`emulateMedia` about line 90, comment about 57): drive the theme through the stored choice. Create `e2e/theme.spec.ts` as design decision 6 with screenshots `e2e/screenshots/theme-light.png`, `theme-dark.png`. Check: `pnpm run build`, then `pnpm exec playwright test e2e/theme.spec.ts e2e/render-rich.spec.ts` in a slot.
