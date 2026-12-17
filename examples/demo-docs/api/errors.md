# Errors

Every error has a stable code, so scripts do not have to read messages.

| Code               | HTTP | Meaning                                  |
| ------------------ | ---- | ---------------------------------------- |
| `discovery_failed` | 503  | The network does not allow announcements |
| `not_paired`       | 403  | The device is known but not paired       |
| `round_failed`     | 502  | A sync round stopped before it finished  |
| `conflict`         | 409  | Two concurrent changes need a decision   |

## Discovery failed

Some networks block the announcements Lumen uses to find peers (guest Wi-Fi, some company networks).

1. Check that both devices are on the same network.
2. Turn off a VPN on either device.
3. If the network blocks announcements, pair by address: `POST /pair` with `address` set.

The relay in R-005 will remove the need for this.

## Round failed

A round that stops halfway is repeated, so the library is never damaged. If it keeps failing, look at the device log and compare the version summaries described in [the sync engine](../guides/sync-engine.md#how-a-sync-round-works).

## Conflict

Not an error of the app but a question for the user. See [Conflicts](../guides/sync-engine.md#conflicts) and R-004.
