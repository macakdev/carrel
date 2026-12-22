# Tasks: rename-folder

## 1. Names

- [ ] 1.1 `rootId` in `src/server/routes/folders.ts` (check: `test/folders-api.test.ts` compares it with the tree's)
- [ ] 1.2 `src/ui/folder-names.ts`: read, save, reset, subscribe (check: `test/folder-names.test.ts`)

## 2. Interface

- [ ] 2.1 `src/ui/Folders.tsx` and `shell.css`: rows with a choose and a rename button, in-place field, dropdown with one folder (check: `e2e/rename-folder.spec.ts`)
- [ ] 2.2 `src/ui/Shell.tsx`: display name on the button, the search label and the tab title (check: the same spec)
- [ ] 2.3 Existing specs follow the new row markup: `several-folders`, `reader-polish` (check: both green)

## 3. Proof

- [ ] 3.1 e2e: rename, cancel, reset, reload, restart on the same port, two folders of one name, keyboard only; screenshots at 1280 and 799 px and dark (check: `pnpm run ci` green, images read)
