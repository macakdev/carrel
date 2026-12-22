<div align="center">

<img src="docs/assets/logo.svg" alt="carrel logo" width="96" height="96" />

# carrel

**Read a folder of Markdown in your browser.**<br />
Tree, outline, links between documents, search. Local and read-only. No config.

[![npm](https://img.shields.io/npm/v/carrel-md.svg)](https://www.npmjs.com/package/carrel-md)
[![CI](https://github.com/macakdev/carrel/actions/workflows/ci.yml/badge.svg?branch=main&event=push)](https://github.com/macakdev/carrel/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node](https://img.shields.io/node/v/carrel-md.svg)](package.json)

```bash
npx carrel-md
```

<img src="docs/assets/demo.gif" alt="carrel opening a folder of Markdown: tree, outline, links between documents, Linked from, search, dark theme and live reload" width="800" />

</div>

---

## Why carrel

Markdown folders are everywhere: project docs, specs, notes, ADRs, and more and more files that an AI agent writes while you watch. Reading them in an editor means raw text. Publishing them with a static site generator means config, a build step and a server.

carrel is the missing middle. Point it at a folder and read it like a small website:

```bash
cd my-docs
npx carrel-md
```

That's it. Your browser opens on `README.md` (or the first document), with the file tree on the left and the outline on the right.

## Features

- **Zero config.** Any folder of `.md` / `.markdown` files works. No index file, no front-matter requirement, no build.
- **File tree.** Folders first, then files. Dot directories, `node_modules` and `.git` are skipped. The URL follows the open document, so Back works and you can share a link on your machine.
- **Outline.** A nested outline of `h1`–`h4` headings that follows your scroll position.
- **Links between documents work.** Click `[text](other.md#section)` and you land at the section. A broken link is marked as broken, with an icon and text, not only a colour.
- **"Linked from".** Every document ends with the list of documents that link to it, with a line of context. Great for finding what depends on a page.
- **ID references.** Write `R-013` or `AD-04` in text and carrel links it to the heading, list item or table row that defines it. Any prefix works (`INV-0042`, `ADR-12`): a prefix counts once the folder defines it three times. Useful for requirement and decision documents.
- **Several folders in one tab.** `carrel docs specs` serves both; a dropdown in the header switches between them, gives them readable names, removes the ones you are done with and stops carrel. Search, "Linked from" and IDs stay within the current folder.
- **What changed since you last read it.** Documents edited since your last visit get a dot in the tree (a collapsed folder shows one too). Open one and the changed blocks are tinted, with a summary bar and "Mark as read". The history stays in your browser.
- **Copy for agent.** Select text, add a note, and copy a ready-made prompt that points the agent at the file and the passage. Notes live for the session.
- **Live reload that keeps your place.** Edit a file (or let an agent edit it) and the page updates in under a second without scrolling you away. New and deleted files appear in the tree.
- **⌘K search** over file names, headings and text.
- **Rich rendering.** GitHub-style tables, task lists, footnotes, emoji, alerts, `==mark==`, KaTeX math, front matter shown as chips, syntax highlighting ([Shiki](https://shiki.style)) and [Mermaid](https://mermaid.js.org) diagrams. Copy buttons on code blocks and heading links, and a print stylesheet.
- **Light and dark theme** with a toggle in the header.
- **A layout you can adjust.** Drag the edge of the file tree to resize it (it is remembered), and fold "Linked from" away when you do not need it.
- **Narrow windows.** The tree and outline fold behind buttons, so a half-screen window is fine.
- **One tab.** Run `carrel` again for the same folder and it reuses the open page instead of opening another tab.
- **Fast on big folders.** On a generated folder of 10,000 files the first document is readable in about 70 ms and search answers in single-digit milliseconds. See [`spikes/scale-10k`](spikes/scale-10k/RESULT.md).

### Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/assets/screenshot-light.png" alt="A document with a Mermaid diagram, the file tree and the outline, light theme" /></td>
    <td width="50%"><img src="docs/assets/screenshot-dark.png" alt="The same document in the dark theme" /></td>
  </tr>
  <tr>
    <td align="center"><sub>Tree, outline, Mermaid and tables. Light and dark theme.</sub></td>
    <td align="center"><sub>Dark theme, one click in the header.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/assets/screenshot-search.png" alt="The ⌘K search palette showing headings and text matches" /></td>
    <td><img src="docs/assets/screenshot-linked-from.png" alt="The Linked from section at the end of a document, with a line of context for each link" /></td>
  </tr>
  <tr>
    <td align="center"><sub>⌘K search over names, headings and text.</sub></td>
    <td align="center"><sub>"Linked from": every document knows who links to it.</sub></td>
  </tr>
</table>

The screenshots are generated from [`examples/demo-docs`](examples/demo-docs) with `node scripts/screenshots.mjs`. To try the same folder yourself, clone the repo and run `carrel examples/demo-docs`.

## Install and use

You need **Node.js 22.12 or newer**.

```bash
# run once, nothing to install
npx carrel-md [folder...]

# or install it
npm install --global carrel-md
carrel [folder...]
```

| Option       | Meaning                                                                                                     |
| ------------ | ----------------------------------------------------------------------------------------------------------- |
| `folder...`  | Folders to serve, one or more. Default: the current directory.                                              |
| `--no-open`  | Do not open the browser. Prints the URL.                                                                    |
| `--port <n>` | Preferred port. Default `4747`; the next free port is used when it is busy. `--port 0` picks any free port. |
| `--version`  | Print the version.                                                                                          |
| `--help`     | Print the help.                                                                                             |

A missing folder gives a one-line error and a non-zero exit code.

### Other ways to get it

Every [release](https://github.com/macakdev/carrel/releases) has the package attached, and each version is also published to GitHub Packages:

```bash
# the package from a release (no registry needed)
npm install --global https://github.com/macakdev/carrel/releases/download/v0.3.0/carrel-md-0.3.0.tgz

# GitHub Packages (npm needs a GitHub token for this registry, even for a public package)
echo "@macakdev:registry=https://npm.pkg.github.com" >> ~/.npmrc
npm install --global @macakdev/carrel-md
```

### Using carrel with AI agents

Coding agents leave a trail of Markdown: plans, specs, notes, changelogs. Keep carrel open on that folder and read the documents as they appear. Edits show up live, links between documents work, and "Linked from" shows what else a page touches.

Because the content may come from a model, carrel treats it as untrusted. See [Security](#security).

## Security

carrel is built to be safe to point at folders you did not write.

- **Read-only.** carrel never writes to the folder it serves. Content is served to `GET` requests only. The two actions of the page, removing a folder from the server and stopping it, need the page's own `Origin` and a custom header, so another website cannot trigger them. A lint rule forbids file-write APIs outside one small module that stores a lock file in your OS state directory.
- **Local only.** The server binds to `127.0.0.1` and rejects requests with a foreign `Host` header, which defeats DNS-rebinding.
- **Path jail.** `../` and symlinks that leave the folder are refused.
- **Sanitised output.** Raw HTML in Markdown goes through an allowlist sanitizer. Scripts, event handlers, `javascript:` links and remote images are removed. A corpus of hostile Markdown is part of the test suite.

Found something? Please read [SECURITY.md](SECURITY.md) and report it privately.

## How it compares

|                                       | carrel | Obsidian / editors | mdBook, MkDocs, Docusaurus    | `glow`   | `grip`               |
| ------------------------------------- | ------ | ------------------ | ----------------------------- | -------- | -------------------- |
| Zero config, any folder               | ✅     | needs a vault      | ❌ needs a config and a build | ✅       | ✅                   |
| Browser UI with tree, outline, search | ✅     | app UI             | ✅ after build                | terminal | page only            |
| "Linked from" backlinks               | ✅     | ✅                 | ❌                            | ❌       | ❌                   |
| Live reload keeping your place        | ✅     | n/a                | dev server                    | ❌       | ✅                   |
| Read-only by design                   | ✅     | ❌                 | n/a                           | ✅       | ✅                   |
| Works offline                         | ✅     | ✅                 | ✅                            | ✅       | needs the GitHub API |

carrel is a reader, not an editor and not a site generator. If you want to write, use your editor. If you want to publish, use a static site generator. If you want to _read a folder right now_, use carrel.

## How it works

A small [Hono](https://hono.dev) server scans the folder, renders Markdown with [markdown-it](https://github.com/markdown-it/markdown-it) and serves a [Preact](https://preactjs.com) single-page app. Links and IDs are rewritten on the server in one place. Mermaid and code highlighting run in the browser. All state lives in memory.

The reasoning behind the main choices is written down in [`docs/decisions.md`](docs/decisions.md).

## Roadmap

- Windows support (paths, the symlink jail and the opener need work)
- `[[wiki links]]` resolved by file name
- A packaged desktop app

Ideas and votes are welcome in [Discussions](https://github.com/macakdev/carrel/discussions).

## Contributing

Bug reports, ideas and pull requests are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) first. It covers setup, the checks, and the few rules the codebase keeps.

Everyone taking part is expected to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

[MIT](LICENSE) © Juraj Macák
