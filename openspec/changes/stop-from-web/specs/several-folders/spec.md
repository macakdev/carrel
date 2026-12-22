## ADDED Requirements

### Requirement: Remove a folder

With two or more folders served, each row of the folder dropdown SHALL have a control that removes the folder from the running server. The folder SHALL leave the dropdown of every open page and its API SHALL answer 404, while the other folders keep working. A page showing the removed folder SHALL switch to a folder still served. The last folder SHALL NOT be removable. Nothing on disk SHALL change.

#### Scenario: Another folder
- **WHEN** `alpha` and `beta` are served, a page reads `alpha` and the user removes `beta`
- **THEN** `beta` leaves the dropdown, `/api/beta/tree` answers 404, the page stays on `alpha`, and a second tab that was reading `beta` shows `alpha`

#### Scenario: The folder being read
- **WHEN** the user removes the folder the page shows
- **THEN** the page opens the first folder still served

#### Scenario: Last folder
- **WHEN** one folder is served
- **THEN** its row has no remove control and a removal request answers 409

#### Scenario: Added again
- **WHEN** a folder was removed and `carrel <folder>` runs
- **THEN** it is served again and the dropdown lists it

### Requirement: Stop Carrel from the page

The folder dropdown SHALL end with "Stop Carrel". It SHALL ask once for confirmation; confirming SHALL end the server process with exit code 0 and remove its lock. Every open page SHALL keep the document on screen and say that Carrel was stopped and which command starts it again with every folder it served, instead of the disconnected banner. A page SHALL reconnect by itself when a server answers on the same address again.

#### Scenario: Confirmed
- **WHEN** the user chooses "Stop Carrel" and confirms
- **THEN** the process exits with 0, the lock file is gone and both open tabs show "Carrel was stopped"

#### Scenario: Cancelled
- **WHEN** the user chooses "Stop Carrel" and then "Cancel"
- **THEN** the server keeps running

## MODIFIED Requirements

### Requirement: The server takes requests from a file

The server SHALL watch the request directory, register the folder named in a request file (an absolute path to a readable directory), delete the file, and send every connected page a `folders` and a `focus` event. A file that is malformed or names no directory SHALL be deleted and ignored. Nothing SHALL be written into a served folder and no HTTP route SHALL add a folder.

#### Scenario: Registered and removed
- **WHEN** a valid request file appears
- **THEN** the folder is listed by `/api/folders` and the file is gone

#### Scenario: Request file mode
- **WHEN** a request file is written for a folder
- **THEN** its mode is 0600

#### Scenario: Bad request file
- **WHEN** a file with invalid JSON, a relative path or a path to a file is placed in the request directory
- **THEN** the server registers nothing, removes the file and keeps running

#### Scenario: GET only
- **WHEN** a POST is sent to any route other than the two actions of `read-only-security`, including `/api/folders`
- **THEN** the status is 405
