# Structural Monitoring with IoT — Bridge SHM Dashboard

**IoT-Based Structural Health Monitoring and Damage Detection of Bridges Using Synchronized Vibration Analysis.**

A fully offline (LAN-only) dashboard for three ESP32 + accelerometer nodes mounted on a bridge:

| Node   | Location                 |
| ------ | ------------------------ |
| NODE-1 | Left End (Abutment A)    |
| NODE-2 | Mid-Span (Center)        |
| NODE-3 | Right End (Abutment B)   |

Built on [next-shadcn-admin-dashboard](https://github.com/arhamkhnz/next-shadcn-admin-dashboard) (Next.js 16, React 19, Tailwind CSS v4, shadcn/ui, Zustand, TanStack Table, Recharts, Zod, Biome).

## Features

- **`/dashboard/bridge-shm`** (default landing page; `/` and `/dashboard` redirect here)
- **Live 3D Bridge Digital Twin** (React Three Fiber + drei `OrbitControls`): deck, side trusses/railings, two abutments, and three ESP32 dev boards with accelerometer breakouts, floating `NODE-x` badges and status LEDs (green / amber / red). The deck bends in its first mode shape (max at mid-span) from live NODE-2 Z data. Click a node to inspect it. Built-in lights only: no HDRI, CDN or remote assets.
- **Dual data pipeline** (`useBridgeTelemetryStore`):
  - `simulator`: Normal Traffic / Heavy Load / Structural Damage (Mid-Span). 100 Hz synchronized samples, 25 Hz UI updates, M-Sync clock offsets under 1 ms. The damage scenario raises NODE-2 amplitude, shifts its frequency, turns its LED red and logs a Critical alert.
  - `live-esp32`: ESP32 nodes `POST /api/telemetry`; the browser receives packets over Server-Sent Events from `GET /api/telemetry/stream`.
- KPI cards, Selected Node Inspector, synchronized Z-axis waveform chart (last 100 samples), filterable Anomaly & Event Log.

## Run on the LAN

```bash
npm install
npm run dev -- -H 0.0.0.0      # development, reachable at http://<laptop-ip>:3000
# or, for the demo:
npm run build && npm start -- -H 0.0.0.0
```

> Fonts are loaded with `next/font/google`, which downloads them **once at build time** and then serves them locally.
> Run `npm install` and `npm run build` once while online; after that `npm start` works with no internet. In `next dev`
> without internet, Next.js falls back to system fonts (everything else works).

## Telemetry API

`POST /api/telemetry` accepts one packet or an array of up to 200 packets:

```json
{ "nodeId": "NODE-1", "timestampMs": 1733760000123, "clockOffsetMs": 0.35, "ax": 0.01, "ay": -0.02, "az": 1.02 }
```

- `nodeId`: `NODE-1 | NODE-2 | NODE-3`
- `ax / ay / az`: acceleration in g. Any mounting orientation works: the dashboard removes the static gravity component from the acceleration magnitude, so a resting node reads ≈ 0 g of vibration
- `clockOffsetMs`: the node's M-Sync offset from the master clock
- Replies `202 {"ok":true,"accepted":1,"subscribers":N}`; invalid packets get `422` with Zod issues.

```bash
curl -X POST http://localhost:3000/api/telemetry \
  -H "Content-Type: application/json" \
  -d '{"nodeId":"NODE-1","timestampMs":1733760000123,"clockOffsetMs":0.35,"ax":0.01,"ay":-0.02,"az":1.02}'
```

`GET /api/telemetry` returns the last packet per node; `GET /api/telemetry/stream` is the SSE feed used by the dashboard
(`event: telemetry`). Switch the twin card to **Live ESP32** to consume it. A node is marked offline after 6 s without packets.

## Where things live

```
src/app/(main)/dashboard/bridge-shm/      page + colocated _components (3D twin, KPIs, inspector, chart, event log)
src/app/api/telemetry/                    POST ingest + SSE stream route handlers
src/lib/bridge-telemetry/                 Zod schema, simulator, vibration analysis thresholds
src/server/telemetry-hub.ts               in-memory pub/sub between the API routes
src/stores/bridge-telemetry/              Zustand store (useBridgeTelemetryStore)
```

Template: MIT © Arham Khan (see `LICENSE`).

## Hardware node (circuit)

See [`docs/wiring-diagram.svg`](docs/wiring-diagram.svg) and the firmware in [`firmware/esp32_node/esp32_node.ino`](firmware/esp32_node/esp32_node.ino).

| MPU6050 (GY-521) | ESP32 DevKit |
| ---------------- | ------------ |
| VCC              | 3V3 (not 5 V) |
| GND              | GND          |
| SCL              | GPIO22       |
| SDA              | GPIO21       |
| AD0              | GND (address 0x68) |
| INT              | not used (GPIO4 optional) |

Edit `NODE_ID`, `WIFI_SSID`, `WIFI_PASS` and `SERVER_URL` (the laptop's LAN IP) in the sketch, flash one board per node.
The node aligns its clock to the laptop with an NTP-style exchange over `GET /api/telemetry` (`serverTimeMs`) and reports the residual error as `clockOffsetMs`.
