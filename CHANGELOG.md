# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0]

First public release.

### Added

- `carrel [folder]` serves a folder of Markdown on `127.0.0.1` and opens it in the browser. `--no-open`, `--port`, `--version`, `--help`.
- File tree, nested outline with the current heading highlighted, narrow-window layout.
- GitHub-flavoured Markdown, task lists, quiet front matter, syntax highlighting and Mermaid diagrams.
- Links between documents, broken links marked, "Linked from" with context lines.
- ID references (`R-013`, `AD-04`) linked to their definitions.
- ⌘K search over file names, headings and text.
- Live reload that keeps the reader's place; the tree follows added and removed files.
- Light and dark theme with a header toggle.
- A repeat run for the same folder reuses the open tab.
- Read-only by design: loopback only, `Host` check, path jail, sanitised HTML.

[Unreleased]: https://github.com/macakdev/carrel/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/macakdev/carrel/releases/tag/v0.1.0
