# Proposal

## Why

A reader of a doc folder wants to know which other docs point at the one in front of them (R-007). Today links only go forward. The owner's docs link by ID as much as by Markdown link (AD-11), so the answer must count both, with a line of context that says why the other doc mentions this one.

## What Changes

- `/api/doc` returns the docs that link to the requested one (Markdown link or ID reference), each with its title, path and a context line taken from the linking doc.
- The reader shows a "Linked from" section at the end of every doc: a clickable list, or "No other doc links here" when there is none (board Doc.LinkedFrom).
- The section fills after first paint (AD-18): the document is served without waiting for the link index, and the list follows from a second request.
- A copy of this repo's own `product/` folder goes to `e2e/fixtures/real-product/`; an e2e test asserts that at least 10 docs get an entry from a doc other than the map.

Out of scope: live update when files change (`live-reload`), a graph view, the "Links out / linked from" counts in the outline panel.

## Capabilities

### New Capabilities
- `linked-from`: backlinks of a document, from Markdown links and ID references, with a context line, served by `/api/doc` and shown at the end of the document.

### Modified Capabilities

## Impact

- Code: `src/core/` (backlink and context computation), `src/server/routes/doc.ts`, `src/ui/Doc.tsx`, a new `src/ui/LinkedFrom.tsx`, `src/ui/doc.css`.
- Requirements: R-007 (first two criteria; the live-update criterion belongs to `live-reload`). Decision: AD-11, AD-18. Board: Doc.LinkedFrom.
- Tests and fixtures: `test/`, `e2e/linked-from.spec.ts`, `e2e/fixtures/linked/`, `e2e/fixtures/real-product/`.
- No new dependency, no network call, no write into the served folder.
