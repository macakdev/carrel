## MODIFIED Requirements

### Requirement: Folder button in the header

The header SHALL show a button named "Folder: <name>" after the brand, showing only the folder's display name, or the folder's own name when it has none. It SHALL open the folder dropdown (`several-folders`), also when one folder is served.

#### Scenario: One folder
- **WHEN** the reader is open on a folder named `sample-product`
- **THEN** the header has an enabled button "Folder: sample-product" showing `sample-product`

### Requirement: Tab title

The tab title SHALL be "<doc title> · <folder name>" with the title from the doc API, and the folder name alone when no document is open (empty folder, missing or deleted document). The folder name SHALL be the display name when the folder has one. The title SHALL change on navigation, when the document's title changes and when the folder is renamed.

#### Scenario: Navigation
- **WHEN** the reader opens `README.md` titled "Hello" in folder `basic` and then another document titled "Other"
- **THEN** the tab title is "Hello · basic" and then "Other · basic"

#### Scenario: Renamed folder
- **WHEN** the folder `basic` is renamed to "Basics" while "Hello" is open
- **THEN** the tab title is "Hello · Basics"
