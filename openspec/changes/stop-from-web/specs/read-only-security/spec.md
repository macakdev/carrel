## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: Only GET is served

The server SHALL answer any request whose method is not GET with 405 and an `Allow: GET` header, for the API and the UI alike, and SHALL NOT run any route handler for it. The only exceptions SHALL be two actions: `POST /api/folders/<id>/remove` and `POST /api/session/stop`.

#### Scenario: Non-GET refused
- **WHEN** a POST, PUT, DELETE, PATCH or HEAD request is sent to `/api/doc`, `/api/asset` or `/`
- **THEN** the status is 405 and the folder is unchanged
