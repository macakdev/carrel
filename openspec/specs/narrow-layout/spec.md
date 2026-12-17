# narrow-layout Specification

## Purpose

Keeps documents readable in a narrow window by folding the file tree and the outline behind header buttons below 800 px, and restoring them when the window is wide enough.

## Requirements

### Requirement: Folded panels below 800 px

When the viewport is narrower than 800 px the shell SHALL hide the file tree and the outline and show the document at the full window width. The header SHALL hold a "Files" button and, when the open document has an outline, an "On this page" button. The reading measure of the document SHALL be the same as in the wide layout.

#### Scenario: Folded at 799 px
- **WHEN** the window is 799 px wide
- **THEN** the tree and the outline are not visible, the two buttons are, and the document is readable at its normal measure

#### Scenario: Three zones at 800 px
- **WHEN** the window is 800 px wide
- **THEN** the tree, the document and the outline are all visible and the two buttons are not

#### Scenario: No outline, no button
- **WHEN** the window is 799 px wide and the open document has no headings
- **THEN** the "On this page" button is not shown

### Requirement: Panel overlays

Activating a header button SHALL open its panel as an overlay over the document and set `aria-expanded="true"` on the button. Only one overlay is open at a time. The overlay SHALL close on Escape (returning focus to its button), on a click outside it, on a second activation of its button, and when a file or heading in it is chosen.

#### Scenario: Open and choose a file
- **WHEN** the reader activates "Files" and then a file in the tree
- **THEN** the overlay closes and the chosen document is shown

#### Scenario: Escape closes
- **WHEN** an overlay is open and the reader presses Escape
- **THEN** the overlay closes and the focus is on the button that opened it

#### Scenario: Keyboard only
- **WHEN** the reader reaches "Files" with Tab and presses Enter
- **THEN** the overlay opens and the tree can be used with the keys it already supports

### Requirement: Panels return when widened

Widening the window to 800 px or more SHALL restore the tree and the outline in their zones and close any open overlay, without a reload.

#### Scenario: Widen with an overlay open
- **WHEN** an overlay is open at 799 px and the window is widened to 800 px
- **THEN** the three zones are shown and no overlay or scrim remains
