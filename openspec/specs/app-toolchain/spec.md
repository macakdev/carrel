# app-toolchain Specification

## Purpose

The runnable base of carrel: the CLI starts a loopback-only server for a folder, reports start-up problems in one line, and serves a page that loads, with checks that prove it end to end.

## Requirements

### Requirement: Folder argument

`carrel [folder]` SHALL serve the given folder, or the current directory when none is given. A folder that does not exist or is not a directory SHALL produce a single-line error on stderr and a non-zero exit code, and no server SHALL start.

#### Scenario: No folder given
- **WHEN** `carrel` runs in a directory without a folder argument
- **THEN** it serves the current directory and prints one line with the URL and that directory

#### Scenario: Missing folder
- **WHEN** `carrel ./nope` runs and `./nope` does not exist
- **THEN** stderr holds exactly one line naming the folder, the exit code is non-zero and nothing listens

### Requirement: Loopback-only server

The server SHALL listen on 127.0.0.1 only and SHALL reject requests whose Host header is not a loopback host with its own port. A socket connecting through a non-loopback address of the machine SHALL fail.

#### Scenario: Non-loopback socket
- **WHEN** a client connects to the server port through a non-loopback address of the machine
- **THEN** the connection is refused

#### Scenario: Foreign Host header
- **WHEN** a request to 127.0.0.1 carries `Host: evil.example`
- **THEN** the response is 403 and no page content is returned

### Requirement: Busy port fallback

When the preferred port is taken, the server SHALL use the next free port and say so in one line. A foreign process holding the port SHALL NOT be affected.

#### Scenario: Preferred port busy
- **WHEN** the preferred port is already bound by another process
- **THEN** the server listens on the next free port and prints one line naming both ports

### Requirement: Opener seam

After the server listens, the CLI SHALL hand the URL to an opener. `--no-open` SHALL skip opening; `CARREL_OPENER=log:<file>` SHALL append the URL to `<file>` instead of launching a browser. The URL SHALL always be printed on stdout.

#### Scenario: Logged opener
- **WHEN** `CARREL_OPENER=log:/tmp/o.log carrel folder` starts
- **THEN** `/tmp/o.log` gains the printed URL and no browser is launched

#### Scenario: No open
- **WHEN** `carrel --no-open folder` starts
- **THEN** the URL is printed and no opener is called

### Requirement: Page loads end to end

The built package SHALL serve a UI page that loads in a browser on the printed URL and shows the first document of the served folder, and `pnpm run ci` SHALL run typecheck, lint, unit tests, the build and a browser test that starts the built CLI with the opener logged, loads the printed URL, takes a screenshot and sees requests to 127.0.0.1 only.

#### Scenario: Built CLI end to end
- **WHEN** the browser test starts `dist/cli/main.js` for a fixture folder with the opener logged
- **THEN** the printed URL loads a page with the fixture's first document text, a screenshot is written under `e2e/screenshots/` and every request in the log is to 127.0.0.1
