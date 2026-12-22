# read-only-security Specification

## Purpose

TBD - created by archiving change read-only-security. Update Purpose after archive.

## Requirements

### Requirement: Only GET is served

The server SHALL answer any request whose method is not GET with 405 and an `Allow: GET` header, for the API and the UI alike, and SHALL NOT run any route handler for it. The only exceptions SHALL be two actions: `POST /api/folders/<id>/remove` and `POST /api/session/stop`.

#### Scenario: Non-GET refused
- **WHEN** a POST, PUT, DELETE, PATCH or HEAD request is sent to `/api/doc`, `/api/asset` or `/`
- **THEN** the status is 405 and the folder is unchanged

### Requirement: Host and path checks

The server SHALL refuse a request whose Host header is not a loopback name with 403, and SHALL refuse a content path that uses `..`, is absolute, or resolves through a symlink to a location outside the served folder.

#### Scenario: Bad Host
- **WHEN** a request carries `Host: evil.example`
- **THEN** the status is 403

#### Scenario: Path escape
- **WHEN** `/api/doc?path=../secret.md` or `/api/asset?path=../x.svg` is requested
- **THEN** the status is 400 and no file outside the folder is read

#### Scenario: Symlink leaving the root
- **WHEN** a symlink inside the folder points to a file or directory outside it and its path is requested
- **THEN** the status is 400 and the target is not read

### Requirement: No writes outside the session folder

A lint rule SHALL fail `pnpm run lint` for a call to an fs write API (`writeFile`, `appendFile`, `mkdir`, `rm`, `rename`, `copyFile`, `symlink`, `createWriteStream` and their sync forms, among others) in any file under `src/` except `src/server/session/`.

#### Scenario: Planted write
- **WHEN** a file under `src/` outside `src/server/session/` calls `writeFileSync`
- **THEN** `pnpm run lint` exits non-zero and names the rule

### Requirement: Fixtures unchanged by the e2e run

The Playwright run SHALL record the content hashes and mtimes of everything under `e2e/fixtures/` before the first test and compare them after the last; any difference SHALL fail the run.

#### Scenario: Untouched fixtures
- **WHEN** the full e2e run finishes
- **THEN** the comparison passes

#### Scenario: Touched fixture
- **WHEN** a test changes or touches a file under `e2e/fixtures/`
- **THEN** the teardown fails the run and names the file

### Requirement: Hostile Markdown is sanitised

Every document of the hostile corpus SHALL render, directly and through `/api/doc`, to HTML without `script`, `iframe`, `object`, `embed` or `style` elements, without `on*` attributes, and without `javascript:`, `vbscript:` or `data:` URLs.

#### Scenario: Corpus through render
- **WHEN** each corpus document is rendered
- **THEN** the HTML satisfies the rule above

#### Scenario: Corpus through the app
- **WHEN** the corpus folder, with an outside symlink, is served and each document is requested through `/api/doc`
- **THEN** the same holds and the symlinked secret is refused

### Requirement: Actions only from the page

The two action routes SHALL run only for a request whose `Origin` equals `http://` plus its `Host` and which carries the header `x-carrel: 1`; any other request to them SHALL be answered with 403 and change nothing. A preflight SHALL be refused, so another website cannot send the header. The actions SHALL change only what the server holds in memory, its own lock and its process.

#### Scenario: Another website
- **WHEN** a POST to an action route has a foreign, missing or `null` Origin, or the Origin of another local port
- **THEN** the status is 403, the folder stays served and the server keeps running

#### Scenario: Missing header
- **WHEN** a POST with the right Origin lacks `x-carrel`
- **THEN** the status is 403

#### Scenario: Preflight
- **WHEN** an OPTIONS request is sent to an action route
- **THEN** the status is 405 without any `Access-Control-Allow` header
