# Security policy

carrel renders Markdown that you may not have written, so security reports are taken seriously.

## Reporting a vulnerability

**Please do not open a public issue.**

Use GitHub's private reporting: go to the [Security tab](https://github.com/macakdev/carrel/security/advisories/new) and choose **Report a vulnerability**. Include:

- what you found and why it matters,
- the smallest Markdown file or request that reproduces it,
- your carrel version (`carrel --version`), Node version and OS.

You can expect an answer within a few days. A fix is released as soon as it is ready, and you will be credited unless you prefer not to be.

## Supported versions

Only the latest released version gets security fixes.

## What carrel promises

These are the guarantees a report can break. They are tested, see [`docs/decisions.md`](docs/decisions.md#ad-03-read-only-and-local-security).

- carrel **never writes** into the folder it serves.
- The server listens on **`127.0.0.1` only** and rejects requests with a foreign `Host` header.
- **`../` and symlinks** that leave the served folder are refused.
- Rendered output is **sanitised**: no scripts, event handlers, `javascript:` links or remote images from Markdown.
- Files outside the served folder cannot be read through any route.

## Out of scope

- Anything that needs you to run carrel on `0.0.0.0` or behind a proxy you configured yourself. carrel does not support exposing it to a network.
- Attacks that need local code execution on your machine.
- Denial of service by pointing carrel at an extremely large folder.
