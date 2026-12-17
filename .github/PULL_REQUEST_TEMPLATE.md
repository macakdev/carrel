## What and why

<!-- The problem this solves, in a sentence or two. Link the issue: Fixes #123 -->

## Checklist

- [ ] `pnpm run ci` passes locally
- [ ] A test covers the change (hostile Markdown goes in `test/corpus/`)
- [ ] Nothing writes outside `src/server/session/`, nothing bypasses the sanitizer or the path jail
- [ ] `CHANGELOG.md` has a line under **Unreleased** (for user-visible changes)
- [ ] Screenshots attached for UI changes, light and dark
