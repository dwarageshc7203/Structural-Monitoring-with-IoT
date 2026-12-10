import type { NodeId, TelemetryPacket } from "@/lib/bridge-telemetry/schema";

export interface ReceivedPacket extends TelemetryPacket {
  /** Server receive time (ms since epoch), used for node online/offline status. */
  receivedAt: number;
}

type Listener = (packet: ReceivedPacket) => void;

interface TelemetryHub {
  listeners: Set<Listener>;
  latest: Map<NodeId, ReceivedPacket>;
  totalReceived: number;
}

/**
 * In-memory pub/sub shared by POST /api/telemetry and GET /api/telemetry/stream.
 * Kept on globalThis so every route bundle (and dev hot reloads) share one instance in the Node.js process.
 */
const globalForHub = globalThis as typeof globalThis & { __bridgeTelemetryHub?: TelemetryHub };

function getHub(): TelemetryHub {
  globalForHub.__bridgeTelemetryHub ??= { listeners: new Set(), latest: new Map(), totalReceived: 0 };
  return globalForHub.__bridgeTelemetryHub;
}

export function publishPacket(packet: TelemetryPacket): ReceivedPacket {
  const hub = getHub();
  const received: ReceivedPacket = { ...packet, receivedAt: Date.now() };
  hub.latest.set(packet.nodeId, received);
  hub.totalReceived += 1;
  for (const listener of hub.listeners) {
    try {
      listener(received);
    } catch {
      hub.listeners.delete(listener);
    }
  }
  return received;
}

export function subscribe(listener: Listener) {
  const hub = getHub();
  hub.listeners.add(listener);
  return () => {
    hub.listeners.delete(listener);
  };
}

export function getHubSnapshot() {
  const hub = getHub();
  return {
    subscribers: hub.listeners.size,
    totalReceived: hub.totalReceived,
    latest: [...hub.latest.values()],
  };
}
