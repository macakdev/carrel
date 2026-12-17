# API endpoints

Every device runs a small local HTTP API on `127.0.0.1:7421`. It is meant for scripts and tools on the same machine.

## GET /peers

Lists the devices found by discovery.

```bash
curl http://127.0.0.1:7421/peers
```

| Field    | Type      | Meaning                      |
| -------- | --------- | ---------------------------- |
| `id`     | `string`  | Device ID                    |
| `name`   | `string`  | Name chosen by the user      |
| `paired` | `boolean` | Whether the device is paired |

Errors: [`discovery failed`](errors.md#discovery-failed).

## POST /pair

Starts pairing with a device.

```json
{ "peerId": "7f3a…c91d", "code": "482913" }
```

Returns `204` when the codes match.

## POST /sync

Starts a sync round with every paired device that is reachable.

```bash
curl -X POST http://127.0.0.1:7421/sync
```

```json
{ "started": 2, "skipped": 1 }
```

What happens next is described in [The sync engine](../guides/sync-engine.md#how-a-sync-round-works).

## GET /photos/:id

Returns a photo's metadata and its current version vector. See the [data model](../architecture.md#data-model).

## Authentication

The API accepts requests from the local machine only. It has no tokens, because it never listens on another address (AD-04).
