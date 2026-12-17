# theme-toggle Specification

## Purpose

TBD - created by archiving change theme-toggle. Update Purpose after archive.

## Requirements

### Requirement: Header theme toggle

The header SHALL hold a button that switches between light and dark. It SHALL have an accessible name ("Dark theme") and expose its state with `aria-pressed` (true when dark is on), be keyboard operable and show the moon icon in light and the sun icon in dark. It SHALL stay reachable in the narrow layout.

#### Scenario: Switching
- **WHEN** the reader activates the toggle while the theme is light
- **THEN** `<html data-theme>` becomes `dark`, the button reports `aria-pressed="true"` and the page background is dark

### Requirement: Light by default, the system ignored

The theme SHALL be `light` unless the reader chose `dark` with the toggle. `prefers-color-scheme` SHALL NOT be read by the CSS or the scripts. The choice SHALL be stored in `localStorage` under `carrel-theme` and an unreadable or invalid value SHALL mean light. Nothing is written into the served folder.

#### Scenario: First visit with a dark system preference
- **WHEN** the browser emulates `prefers-color-scheme: dark` and there is no stored choice
- **THEN** `data-theme` is `light` and the page background is light

### Requirement: Theme applied before first paint

An inline script in `index.html`, before the stylesheet and the app bundle, SHALL set `data-theme` from the stored choice, so a reload shows no frame of the other theme.

#### Scenario: Reload keeps dark
- **WHEN** the reader chose dark and reloads
- **THEN** `data-theme` is `dark` at `DOMContentLoaded`, before the app script runs

### Requirement: Surfaces follow the theme

Documents, code blocks (Shiki variables), Mermaid diagrams, the tree, the outline, the disconnected banner and the narrow-layout overlays SHALL follow `data-theme`, and every text color SHALL keep a contrast of at least 4.5:1 against its background in both themes. Changing the theme SHALL redraw Mermaid diagrams without a reload.

#### Scenario: Diagram follows a switch
- **WHEN** a document with a diagram is open and the reader switches to dark
- **THEN** the diagram is redrawn with Mermaid's dark theme
