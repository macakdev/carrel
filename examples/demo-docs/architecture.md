# Architecture

Lumen is a peer-to-peer app. There is no central server that holds your photos. Each device runs the same three layers.

## Overview

```mermaid
flowchart LR
    UI[App UI] --> Store[(Local store)]
    Store --> Sync[Sync engine]
    Sync <-->|encrypted rounds| Peer[Other device]
    Disc[Discovery] -.-> Sync
```

The layers, from the top:

1. **App UI** reads and writes the local store only. It never waits for the network.
2. **Local store** holds photos, albums and a change log. See [the data model](#data-model).
3. **Sync engine** exchanges the change log with peers. See [The sync engine](guides/sync-engine.md).

## Data model

Every photo has a stable ID and a version vector.

| Field       | Type       | Meaning                           |
| ----------- | ---------- | --------------------------------- |
| `id`        | `string`   | Content hash of the original file |
| `albumIds`  | `string[]` | Albums that contain the photo     |
| `version`   | `Vector`   | One counter per device            |
| `deletedAt` | `number?`  | Tombstone time, if deleted        |

```ts
interface Photo {
  id: string;
  albumIds: string[];
  version: Record<string, number>;
  deletedAt?: number;
}
```

### Why tombstones

A deleted photo stays as a tombstone until every known device has seen the deletion. Otherwise an offline device would bring the photo back. This follows AD-02.

## Discovery

Devices announce themselves on the local network and answer with their device ID. Discovery only finds peers. It never moves photos. The announcement format is in [the API](api/endpoints.md#get-peers).

## Security

- Peers prove themselves with a key pair created at first launch (AD-04).
- Every round is encrypted. A device that is not paired is ignored.
- The library is stored on disk in the format the operating system already protects.

See also [Requirements](requirements.md) and [Decisions](decisions.md).
