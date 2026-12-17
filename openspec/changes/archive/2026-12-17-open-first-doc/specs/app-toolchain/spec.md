# Spec Delta

## MODIFIED Requirements

### Requirement: Page loads end to end

The built package SHALL serve a UI page that loads in a browser on the printed URL and shows the first document of the served folder, and `pnpm run ci` SHALL run typecheck, lint, unit tests, the build and a browser test that starts the built CLI with the opener logged, loads the printed URL, takes a screenshot and sees requests to 127.0.0.1 only.

#### Scenario: Built CLI end to end
- **WHEN** the browser test starts `dist/cli/main.js` for a fixture folder with the opener logged
- **THEN** the printed URL loads a page with the fixture's first document text, a screenshot is written under `e2e/screenshots/` and every request in the log is to 127.0.0.1
