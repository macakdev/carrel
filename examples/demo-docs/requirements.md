# Requirements

What Lumen must do. Each requirement has an ID that other documents refer to.

## R-001 Find my devices

Devices on the same network find each other within five seconds, without any setup beyond pairing.

- [x] Discovery works on Wi-Fi and Ethernet
- [x] A new device shows up in the list in under 5 s
- [x] Devices on a different network are not listed

Built on the [discovery layer](architecture.md#discovery).

## R-002 Keep libraries in sync

Photos and albums added, changed or deleted on one device appear on the others.

- [x] A new photo reaches a paired device in under 30 s on the same network
- [x] Albums sync with their order
- [x] A deletion reaches every device and is not undone by an offline one (AD-02)

How it works: [The sync engine](guides/sync-engine.md).

## R-003 Work offline

The app is fully usable with no network. Changes made offline sync when the device is back.

## R-004 Review conflicts

When two devices change the same photo, the user sees both versions and picks one.

- [ ] A conflict list on the home screen
- [ ] Side-by-side view of both versions
- [ ] A choice is remembered and applied everywhere

Rules for detecting a conflict are in [the sync engine](guides/sync-engine.md#conflicts).

## R-005 Sync across networks

Devices on different networks sync through an encrypted relay that cannot read the photos.

> Status: not started. Depends on AD-05 being accepted.

## Priorities

| ID    | Priority | Status      |
| ----- | -------- | ----------- |
| R-001 | P0       | done        |
| R-002 | P0       | done        |
| R-003 | P0       | done        |
| R-004 | P1       | in progress |
| R-005 | P2       | planned     |
