# several-folders Specification

## Purpose

One carrel server serves several folders in one browser tab. Each folder has its own path jail, indexes and URL name, a later run adds its folder to the running server, and the header dropdown switches between folders.

## Requirements

### Requirement: One server serves several folders

`carrel a b` SHALL register both folders in one server and open one tab at the first folder. Folders SHALL be identified by their real path: a folder given twice, or through a symlink to a folder already registered, SHALL be registered once. A folder named like a UI path (`api`, `assets`) SHALL get a suffix.

#### Scenario: Two folders, one tab
- **WHEN** `carrel a b` runs
- **THEN** one server starts, the opener is called once with the URL of `a`, and `/api/folders` lists `a` and `b`

#### Scenario: Same folder twice
- **WHEN** `carrel a a` runs
- **THEN** `/api/folders` lists one folder

### Requirement: Folder ids and URLs

Each folder SHALL have a stable id used as the first URL segment: its name, or the name with `-2`, `-3` in registration order when two folders have the same name. Pages SHALL be `/<folder>/<path>`. A page request whose first segment is not a folder id (including `/`) SHALL be redirected (302) to the same path under the first folder.

#### Scenario: Same name twice
- **WHEN** `~/x/docs` and `~/y/docs` are served
- **THEN** their ids are `docs` and `docs-2`

#### Scenario: Old URL
- **WHEN** `/guide/a.md` is requested and `guide` is not a folder id
- **THEN** the answer is a redirect to `/<first folder>/guide/a.md`

#### Scenario: Reload and Back
- **WHEN** the user opens `/b/x.md`, follows a link to `/b/y.md`, presses Back and reloads
- **THEN** `x.md` of folder `b` is shown and the URL stays `/b/x.md`

### Requirement: Folder list

`GET /api/folders` SHALL return `{ "folders": [{ "id", "name", "path", "rootId" }] }` in registration order, where `path` is the real path with the home folder shortened to `~` and `rootId` is the same root id `/api/<folder>/tree` returns.

#### Scenario: List
- **WHEN** two folders are served
- **THEN** `/api/folders` lists both with id, name, shortened path and root id, in the order given

### Requirement: The API takes the folder

Every content route SHALL be under the folder: `/api/<folder>/doc`, `/api/<folder>/tree`, `/api/<folder>/asset`, `/api/<folder>/search`, with the behaviour the routes had for the single served folder. An unknown folder id SHALL answer 404. `/api/events` and `/api/session` SHALL stay one per server.

#### Scenario: Unknown folder
- **WHEN** `/api/nope/tree` is requested
- **THEN** the status is 404

### Requirement: A jail per root

A path SHALL be resolved against the root of the folder in the URL only. A path that leaves its root, including a path that points into another served folder (`../b/x.md`, or a symlink to it), SHALL be refused with 400 and nothing outside the root SHALL be read.

#### Scenario: Escape into another root
- **WHEN** folders `a` and `b` are served and `/api/a/doc?path=../b/x.md` is requested
- **THEN** the status is 400 and `b/x.md` is not read

#### Scenario: Asset across roots
- **WHEN** `/api/a/asset?path=../b/img.svg` is requested
- **THEN** the status is 400

### Requirement: Indexes stay within the folder

Scan, tree, link index, ID definitions, Linked from and the search index SHALL be built per root, when the root is first opened, and SHALL NOT include another root's files. An ID or a file name that exists in two folders SHALL resolve to the current folder's own definition.

#### Scenario: Same ID in two folders
- **WHEN** both `a` and `b` define `R-001` in `README.md` with different titles
- **THEN** a reference to `R-001` in `a` links to `a`'s definition, in `b` to `b`'s, and Linked from lists only documents of the same folder

#### Scenario: Search within the folder
- **WHEN** a word occurs only in folder `b` and `/api/a/search?q=<word>` is requested
- **THEN** there are no results

#### Scenario: Lazy root
- **WHEN** a server starts with folders `a` and `b` and only `a` is opened
- **THEN** no index or watcher for `b` has been built

### Requirement: Links and assets keep the folder

Document links, ID references, images, search results, Linked from entries and outline anchors SHALL address the current folder (`/<folder>/<path>#<anchor>`, `/api/<folder>/asset?...`). A link that leaves the folder SHALL be an inert broken link.

#### Scenario: Link in the second folder
- **WHEN** a document of folder `b` links to `other.md`
- **THEN** the rendered link is `/b/other.md` and opens in place

### Requirement: A repeat run joins the running server

A run that finds a live server SHALL hand it each of its folders not yet registered by writing a request file with mode 0600 into carrel's state directory, then wait until `/api/folders` lists the folder (up to 3 s). With a page connected the run SHALL open no tab and print `carrel: added <name> to <url> (switch to the tab marked ● in your browser)`; with none it SHALL open the folder's URL once.

#### Scenario: Third folder, no second tab
- **WHEN** a server holds `a` and `b` with one page connected and `carrel c` runs
- **THEN** `/api/folders` lists `a`, `b`, `c`, the page receives `folders` and `focus` events, the opener is not called and the exit code is 0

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

### Requirement: Folder dropdown

The header's folder button SHALL open a dropdown listing every folder with its initials, name and shortened path, the current one marked, and the line "Add a folder by running `carrel ~/path` in a terminal. It opens here, in the same tab." Choosing a folder SHALL open that folder's first document and close the dropdown. The dropdown SHALL open with one folder too. Every control in it SHALL be reachable by Tab, and the dropdown SHALL close when the focus leaves it.

#### Scenario: Switch folder
- **WHEN** two folders are served and the user opens the dropdown and chooses the second
- **THEN** the URL begins with the second folder's id, the tree shows its files and the dropdown closes

#### Scenario: Keyboard
- **WHEN** the button is focused and the user presses Enter, ArrowDown, Enter
- **THEN** the dropdown opens and the second folder is chosen; Escape closes it and returns the focus to the button; a click outside also closes it

#### Scenario: Folder added while open
- **WHEN** `carrel c` joins while the page is open
- **THEN** the dropdown lists `c` without a reload

#### Scenario: One folder
- **WHEN** one folder is served
- **THEN** the folder button opens the dropdown with that one folder

### Requirement: Pages follow the folder list

The page SHALL refetch `/api/folders` on a `folders` event.

#### Scenario: Event
- **WHEN** a `folders` event arrives
- **THEN** the page requests `/api/folders` again

### Requirement: Folder display names

Each row of the folder dropdown SHALL offer renaming, which turns the name into a text field holding the current name. Enter or leaving the field SHALL save; Escape SHALL cancel and keep the dropdown open. The saved name SHALL be shown in the dropdown with initials made from it, on the header's folder button and in the tab title; the folder's path SHALL stay visible in its row.

#### Scenario: Rename and save
- **WHEN** the user activates rename on the folder `development`, types "Product line" and presses Enter
- **THEN** the row, the header button and the tab title show "Product line", the initials are "PL", the path is unchanged and the URL still begins with `/development/`

#### Scenario: Cancel
- **WHEN** the user types a new name and presses Escape
- **THEN** the old name is shown and the dropdown stays open

#### Scenario: Keyboard only
- **WHEN** the dropdown is open and the user tabs to a rename control and presses Enter
- **THEN** the field has the focus, and after saving the focus is back on that control

### Requirement: Display names stay in the browser

A display name SHALL be kept in the browser only, keyed by the folder's root id. An empty name, or the folder's own name, SHALL remove it. URLs, the served folder and the server SHALL NOT change.

#### Scenario: Reset
- **WHEN** the user saves an empty name
- **THEN** the folder's own name is shown again

#### Scenario: Reload and restart
- **WHEN** a folder was renamed and the page is reloaded, or the server is restarted on the same port
- **THEN** the display name is still shown

#### Scenario: Two folders with the same name
- **WHEN** `~/x/docs` and `~/y/docs` are served and the first is renamed
- **THEN** the second keeps its name

### Requirement: Remove a folder

With two or more folders served, each row of the folder dropdown SHALL have a control that removes the folder from the running server after a confirmation in a modal dialog; cancelling SHALL change nothing. The folder SHALL leave the dropdown of every open page and its API SHALL answer 404, while the other folders keep working. A page showing the removed folder SHALL switch to a folder still served. The last folder SHALL NOT be removable. Nothing on disk SHALL change.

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
