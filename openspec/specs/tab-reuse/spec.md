# tab-reuse Specification

## Purpose

TBD - created by archiving change tab-reuse. Update Purpose after archive.

## Requirements

### Requirement: One server per folder

`carrel` SHALL write a lock file named after the hash of the served folder's real path into the OS state directory (`CARREL_STATE_DIR` overrides it) holding `{ pid, port, rootHash }`, and SHALL remove it when the server closes cleanly. A different folder SHALL get its own lock file and its own server. A lock whose server does not answer, whose pid is gone, or that answers for another folder SHALL be ignored and replaced.

#### Scenario: Lock written and removed
- **WHEN** `carrel` serves a folder and is then closed
- **THEN** the lock file exists with this process's pid and port while it runs, and is gone afterwards

#### Scenario: Different folder
- **WHEN** `carrel` runs for folder A while a server for folder B is live
- **THEN** a second server starts for A, on its own port, and B's lock file is untouched

#### Scenario: Stale lock
- **WHEN** a lock file names a port nothing listens on
- **THEN** `carrel` starts a new server and replaces the lock

### Requirement: A repeat run reuses a connected page

A repeat run for a folder whose server is live and has at least one page connected to `/api/events` SHALL send the page a `focus` event, open nothing, print `carrel: already open at <url> (switch to the tab marked ● in your browser)` and exit 0. The text SHALL NOT claim that the tab was brought to the front.

#### Scenario: Page connected
- **WHEN** one page is connected and `carrel` runs again for the same folder
- **THEN** the exit code is 0, the opener is called zero times, the output contains "already open", and the page receives a `focus` event

### Requirement: A repeat run with no page opens once

A repeat run for a live server with no page connected SHALL call the opener exactly once with that server's URL and start no second server. A first run SHALL call the opener exactly once.

#### Scenario: No page connected
- **WHEN** a server is live with no connected page and `carrel` runs again for the same folder
- **THEN** the opener is called once with the live server's URL and no new server starts

### Requirement: The page shows the focus event

On a `focus` event the page SHALL prefix the document title with `● ` for a few seconds and call `window.focus()`. Nothing SHALL depend on the call raising the tab.

#### Scenario: Title flash
- **WHEN** the page receives a `focus` event
- **THEN** its title starts with `● ` and returns to the original within five seconds

### Requirement: Session routes are loopback and read-only

The routes that report the page count and send the `focus` event SHALL answer only loopback hosts and SHALL change nothing on disk.

#### Scenario: Foreign host
- **WHEN** a session route is requested with a non-loopback `Host`
- **THEN** the answer is 403
