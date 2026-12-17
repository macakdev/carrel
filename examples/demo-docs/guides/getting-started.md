# Getting started

Run Lumen from source in about five minutes.

## Requirements

- Node.js 22 or newer
- Two devices on the same network, or two terminals on one machine

## Install

```bash
git clone https://example.com/lumen.git
cd lumen
npm install
npm run build
```

## Start the first device

```bash
npm start -- --name laptop
```

You should see:

```text
Lumen 1.4.0
Device laptop (id 7f3a…c91d)
Discovery listening on the local network
```

## Start a second device

In a second terminal, give it a different name and library folder:

```bash
npm start -- --name desktop --library ./library-b
```

The two devices find each other. List the peers:

```bash
curl http://127.0.0.1:7421/peers
```

```json
{
  "peers": [{ "id": "7f3a…c91d", "name": "laptop", "paired": false }]
}
```

## Pair and sync

1. Open the pairing screen on either device.
2. Confirm the same six-digit code on both.
3. Add a photo to `library-b`. It shows up on the laptop within seconds.

If nothing happens, see [Errors](../api/errors.md#discovery-failed). To understand what just happened, read [The sync engine](sync-engine.md).

## Next

- [Architecture](../architecture.md)
- [API endpoints](../api/endpoints.md)
