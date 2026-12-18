# Spec Delta

## ADDED Requirements

### Requirement: One server per machine

`carrel` SHALL write one lock file, keyed per server and not per folder, into the OS state directory (`CARREL_STATE_DIR` overrides it) holding `{ pid, port }`, and SHALL remove it when the server closes cleanly. A run that finds a live server SHALL join it (see several-folders) instead of starting another. A lock whose server does not answer `/api/session`, whose pid is gone, or whose answer carries another pid SHALL be ignored and replaced.

#### Scenario: Lock written and removed
- **WHEN** `carrel` serves folders and is then closed
- **THEN** the lock file exists with this process's pid and port while it runs, and is gone afterwards

#### Scenario: Second run joins
- **WHEN** `carrel` runs for folder A while a server for folder B is live
- **THEN** no second server starts, A is added to the live server and the lock is untouched

#### Scenario: Stale lock
- **WHEN** the lock file names a port nothing listens on
- **THEN** `carrel` starts a new server and replaces the lock

## MODIFIED Requirements

### Requirement: A repeat run reuses a connected page

A repeat run for a folder the live server already holds, with at least one page connected to `/api/events`, SHALL send the page a `focus` event, open nothing, print `carrel: already open at <url> (switch to the tab marked ● in your browser)` and exit 0. The text SHALL NOT claim that the tab was brought to the front.

#### Scenario: Page connected
- **WHEN** one page is connected and `carrel` runs again for the same folder
- **THEN** the exit code is 0, the opener is called zero times, the output contains "already open", and the page receives a `focus` event

## REMOVED Requirements

### Requirement: One server per folder

**Reason**: AD-30 lifts it: one server serves several folders, keyed by one lock per server.
**Migration**: "One server per machine" in this capability; a run for another folder joins the live server through a request file (AD-37).
