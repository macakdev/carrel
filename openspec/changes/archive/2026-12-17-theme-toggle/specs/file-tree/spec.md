# file-tree Specification

## MODIFIED Requirements

### Requirement: Reader shell

The page SHALL have three zones as in the board Reader.Main: a header naming Carrel and the folder, the tree in the left panel, the document in the middle `main`, and an empty `aside` labelled "On this page" for the outline of a later change. The shell SHALL use the light or dark theme chosen with the header toggle (light by default, the system scheme ignored, see `theme-toggle`), use `rem` units, show a visible focus ring, and add no edit, save or new-file affordance.

#### Scenario: Three zones
- **WHEN** a document is open
- **THEN** the page has a `nav` with the tree, a `main` with the document and an `aside` named "On this page" that holds no outline
