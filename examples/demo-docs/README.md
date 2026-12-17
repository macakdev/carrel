---
title: Lumen handbook
status: draft
owner: platform team
---

# Lumen handbook

Lumen keeps your photo library in sync across every device you own, without a cloud account. This folder is the working handbook of the project: what we build, how it fits together and why.

> Try it: open this folder with `npx carrel-md examples/demo-docs`, then press **⌘K** and type `sync`.

## Start here

| If you want to…                 | Read                                                  |
| ------------------------------- | ----------------------------------------------------- |
| understand the pieces           | [Architecture](architecture.md)                       |
| know what we promised           | [Requirements](requirements.md)                       |
| see why it is built this way    | [Decisions](decisions.md)                             |
| run Lumen on your machine       | [Getting started](guides/getting-started.md)          |
| learn how devices agree         | [The sync engine](guides/sync-engine.md)              |
| talk to a device from your code | [API endpoints](api/endpoints.md)                     |
| see what went wrong, and why    | [Errors](api/errors.md)                               |
| catch up on the last planning   | [Planning notes, December](notes/2026-12-planning.md) |

## Status

- [x] Peer discovery on the local network (R-001)
- [x] Two-way sync of photos and albums (R-002)
- [ ] Conflict review screen (R-004)
- [ ] Encrypted relay for devices on different networks (R-005)

## How the documents refer to each other

Documents link normally, like [the sync engine](guides/sync-engine.md#how-a-sync-round-works). Requirements and decisions also link by ID: **R-002** points at the requirement, **AD-03** at the decision. Every page ends with a **Linked from** list, so you can see what depends on it.

<details>
<summary>Glossary</summary>

- **Device**: a phone, tablet or computer running Lumen.
- **Library**: the set of photos and albums one person owns.
- **Round**: one exchange between two devices.

</details>
