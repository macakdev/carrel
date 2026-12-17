# Contributing to carrel

Thanks for helping. carrel is a small tool with a clear promise: **read a folder of Markdown, locally, read-only**. Contributions that keep that promise sharp are the easiest to merge.

## Before you start

- **Bug?** Open an issue with the steps, your OS, Node version and `carrel --version`. A minimal Markdown file that triggers it is the best report.
- **Idea or feature?** Open an issue or a Discussion first. A short note on the problem it solves saves both of us time, especially for anything that touches the [read-only promise](docs/decisions.md#ad-03-read-only-and-local-security).
- **Security issue?** Do not open a public issue. See [SECURITY.md](SECURITY.md).
- Small fixes (typos, docs, an obvious bug) can go straight to a pull request.

Good first issues are labelled [`good first issue`](https://github.com/macakdev/carrel/labels/good%20first%20issue).

## Development setup

You need Node.js 22.12+ and [pnpm](https://pnpm.io) (the version is pinned in `package.json`; `corepack enable` picks it up).

```bash
git clone https://github.com/macakdev/carrel.git
cd carrel
pnpm install
pnpm run playwright:install   # once per machine: downloads Chromium for the browser tests
pnpm run build
node dist/cli/main.js test/corpus   # try it on a folder
```

## The checks

| Command          | What it runs                                          | When                           |
| ---------------- | ----------------------------------------------------- | ------------------------------ |
| `pnpm run check` | typecheck, lint (Biome), unit and HTTP tests (Vitest) | the fast loop, run it often    |
| `pnpm run ci`    | `check` + build + Playwright browser tests            | before you open a pull request |

A pull request must pass `pnpm run ci`. The same command runs in GitHub Actions.

A few tests check a time budget (for example "first document of 10,000 files in under 2 s"). The budgets are for a normal developer machine. When `CI` is set they are tripled, because shared runners are slower. On a slow laptop set `TIMING_FACTOR=2` (or higher) instead of loosening a test.

## Project layout

```
src/cli/      the command line and the browser opener
src/core/     pure logic: scanning, rendering, links, IDs, search documents
src/server/   Hono routes, watcher, search index, path jail, session lock
src/ui/       the Preact app and its CSS
test/         Vitest tests (hostile Markdown goes in test/corpus/)
e2e/          Playwright tests and their fixture folders
spikes/       throwaway prototypes, outside typecheck, tests and the build
docs/         architecture decisions
scripts/      helpers such as the 10,000-file fixture generator
```

## Rules the code keeps

1. **carrel never writes into the served folder.** Writes to disk are allowed only in `src/server/session/`. A Biome rule (`lint/no-fs-write.grit`) fails the lint otherwise. The e2e run also fails if `e2e/fixtures/` changes.
2. **Everything rendered is sanitised.** Output of `renderMarkdown` always passes the sanitizer. Do not add a path around it.
3. **File access goes through the jail.** Any route that touches a file uses `resolveInside` in `src/server/jail.ts`.
4. **Routes and components are registered by appending one line** in `src/server/routes/index.ts` and `src/ui/App.tsx`. This keeps merges small.
5. **Few dependencies.** Each new runtime dependency needs a reason in the pull request. Anything only the browser uses is bundled by Vite and belongs in `devDependencies`.
6. **Tests with the change.** A bug fix comes with a test that fails without it. Hostile or odd Markdown goes in `test/corpus/`.

The reasons behind the big choices are in [`docs/decisions.md`](docs/decisions.md). Comments in the code refer to them as `AD-nn`.

## Pull requests

- Keep a pull request to one change. Describe the problem, not only the diff.
- Include a screenshot for visible UI changes, light and dark.
- Follow the existing style. Biome formats the code (`pnpm exec biome check --write`).
- Add a line to `CHANGELOG.md` under **Unreleased** for anything a user would notice.
- Commit messages: a short imperative summary, for example `fix: bare URLs in text are clickable`. Conventional prefixes (`fix:`, `feat:`, `docs:`, `chore:`, `test:`) are welcome.

## Large folders

`node scripts/gen-fixture.mjs` writes a seeded 10,000-file fixture to `.cache/fixtures/scale-10k` (flags `--files`, `--seed`, `--out`, `--clean`). Use it when you change scanning, indexing or search.

## Releasing (maintainers)

1. Move the **Unreleased** notes in `CHANGELOG.md` under a new `## [x.y.z]` heading and fix the links at the bottom.
2. Set the same version in `package.json` and `src/core/version.ts` (a test checks they match).
3. Run `pnpm run ci`, commit, and push to `main`. Wait for the CI to be green.
4. `git tag vx.y.z && git push origin vx.y.z`.

The [release workflow](.github/workflows/release.yml) checks that the tag matches `package.json`, runs the full `ci`, creates the GitHub release (notes come from `CHANGELOG.md`, the package is attached) and publishes to GitHub Packages as `@<owner>/carrel-md`. It also publishes to npm with provenance when the repository has an `NPM_TOKEN` secret.

## Code of Conduct

By taking part you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

By contributing you agree that your contribution is licensed under the [MIT License](LICENSE).
