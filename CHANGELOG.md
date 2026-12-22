# Changelog

All notable changes are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.3.0]

### Added

- Rename a folder in the header dropdown. The display name shows in the dropdown, the header and the tab title. It is kept in your browser, so the folder on disk and the URLs do not change.
- Remove a folder from the running server in the dropdown, after a confirmation. It closes in every tab and its files stay as they are.
- Stop Carrel from the dropdown. Every open page then shows the command that starts it again with the same folders.

### Changed

- The folder dropdown also opens when one folder is served.
- The server accepts two requests that are not `GET`: removing a folder and stopping the server. Both are refused unless they come from Carrel's own page.

### Fixed

- Going back to a folder that is no longer served opens one that is.

## [0.2.0]

### Added

- Several folders in one server and one tab: `carrel <folder>...`, a folder dropdown in the header, routes under `/<folder>/…`. A repeat run adds its folders to the running server.
- What changed since you last read a document: a dot on changed files and on collapsed folders that contain one, tinted changed blocks, a summary bar and "Mark as read". The history is kept in the browser.
- Copy for agent: select text, add a note and copy a prompt that names the file and the passage.
- ID references with any prefix, found in headings, list items and table rows; a prefix counts once the folder defines it three times.
- Fuller Markdown: footnotes, emoji, alerts, `==mark==`, KaTeX math, front matter as chips, copy buttons, heading links and a print stylesheet.
- Reader polish: a folder button, a meta line under the title (words, age, links), a tab title of `<document> · <folder>`, Mermaid in the theme's colours.
- The file tree can be resized by dragging its edge; the width is remembered.

### Changed

- "Linked from" starts collapsed and lines up with the article.
- Folders are bold in the file tree.
- The API is scoped by folder: `/api/<folder>/doc|tree|asset|search`; the old unscoped `/api/doc` is gone.

### Fixed

- A changed document inside a collapsed folder was not marked.
- The tab-reuse and reader-polish browser tests no longer depend on timing and fixture age.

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

[Unreleased]: https://github.com/macakdev/carrel/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/macakdev/carrel/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/macakdev/carrel/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/macakdev/carrel/releases/tag/v0.1.0
