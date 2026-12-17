# Decisions

Short records of the choices that shape Lumen. Each one has an ID.

## AD-01 Peer to peer, no central server

**Status:** accepted

Photos are private. A central server would hold every user's library and become a target and a bill. Devices talk to each other directly.

**Consequence:** two devices that are never online together cannot sync. R-005 adds an encrypted relay for that case.

## AD-02 Version vectors and tombstones

**Status:** accepted

Each photo carries a version vector, and a deletion is kept as a tombstone until every known device has seen it.

**Why:** timestamps lie when device clocks differ. Vectors tell us what happened before what, so we only ask the user when two changes are truly concurrent. See [conflicts](guides/sync-engine.md#conflicts).

## AD-03 Sync in rounds over one connection

**Status:** accepted

Two devices exchange their change logs in rounds over a single encrypted connection. A round is small, safe to repeat and cheap to resume.

## AD-04 Key pair per device

**Status:** accepted

Every device creates a key pair at first launch. Pairing exchanges the public keys. There are no passwords and no accounts.

## AD-05 Relay without access to content

**Status:** proposed

For devices on different networks, a relay forwards encrypted rounds. It sees who talks to whom and how much, never what.

**Open question:** who runs the relay? Options are the project, the user, or both. Tracked in [the December planning notes](notes/2026-12-planning.md).

## Index

| ID    | Decision                        | Status   |
| ----- | ------------------------------- | -------- |
| AD-01 | Peer to peer, no central server | accepted |
| AD-02 | Version vectors and tombstones  | accepted |
| AD-03 | Sync in rounds                  | accepted |
| AD-04 | Key pair per device             | accepted |
| AD-05 | Relay without access to content | proposed |
