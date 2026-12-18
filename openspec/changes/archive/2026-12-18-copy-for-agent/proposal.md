# Proposal: copy-for-agent

## Why

R-017 asks that the reader collects notes on selected passages and copies them as one prompt that names each passage's file and nearest heading, without writing to disk (BA-03, AD-27). The owner wants to hand feedback to the agent; Carrel does only the read-side handoff, so it stays read-only and GET-only (AD-03) and the sanitizer is untouched. AD-34 fixes the pattern (board Doc.NoteForAgent, variant A): a popover on the selection takes the note, a floating tray at the bottom right collects them. The tray also works in the narrow window beside the terminal.

## What Changes

- `src/ui/notes.ts` (new): the pure part. Note model, session-storage store keyed by folder, nearest-heading lookup, prompt builder.
- `src/ui/NoteForAgent.tsx` (new): the "Note for agent" action on a selection, the popover (Cancel, Add note, ⌘↵), the keyboard shortcut, and the tray (Copy prompt, Clear, collapse).
- `src/ui/Doc.tsx`: mounts `NoteForAgent` next to the article (one line plus a `folder` prop); `src/ui/Shell.tsx` passes `tree.name` as that prop.
- `src/ui/doc.css` or `src/ui/shell.css`: styles for the popover, the action and the tray in both themes.
- Tests: Vitest for `notes.ts`; Playwright `e2e/copy-for-agent.spec.ts` with a screenshot.

## Out of scope

Any channel to the agent (CLI, hook, MCP), threads or replies, source line numbers, sanitizer changes, notes kept across browser sessions or shared between tabs.

## Capabilities

### New Capabilities

- `copy-for-agent`: selection action, popover, tray, prompt format, per-folder session storage, clipboard-only.

### Modified Capabilities

None.

## Impact

- Requirements: R-017 (all four criteria).
- Decisions: AD-27, AD-34, AD-03, AD-05.
- Boards: Doc.NoteForAgent (variant A).
- Code: `src/ui/notes.ts`, `src/ui/NoteForAgent.tsx`, `src/ui/Doc.tsx`, `src/ui/Shell.tsx`, one stylesheet, `test/notes.test.ts`, `e2e/copy-for-agent.spec.ts`.
- Verification: V1 (Playwright: selection, popover, tray, clipboard read with permissions granted on the test context, reload, request listener), V2 (screenshot against Doc.NoteForAgent).
