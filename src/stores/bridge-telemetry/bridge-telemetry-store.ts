import { create } from "zustand";

import { classifyNode, healthScore, peakAbs, rms } from "@/lib/bridge-telemetry/analysis";
import {
  type DataMode,
  NODE_IDS,
  NODE_META,
  type NodeId,
  type Scenario,
  type Severity,
  type TelemetryPacket,
} from "@/lib/bridge-telemetry/schema";

/** Rolling window for the synchronized waveform chart. */
export const WAVEFORM_WINDOW = 100;
/** Samples used for per-node RMS / peak (≈1 s at 100 Hz). */
const ANALYSIS_WINDOW = 100;
const MAX_EVENTS = 250;
/** A live node is considered offline after this long without packets. */
export const OFFLINE_AFTER_MS = 6000;
/** Gravity baseline tracker: per-sample EMA weight (~0.16 Hz high-pass at 100 Hz sampling). */
const BASELINE_ALPHA = 0.01;
/** Same-severity events for a node are rate limited to one per interval. */
const EVENT_COOLDOWN_MS = 5000;
/** Samples within this window (after clock-offset correction) are drawn on the same timeline row. */
const SYNC_BUCKET_MS = 8;

export type NodeStatus = Severity | "Offline";

export interface NodeLiveState {
  id: NodeId;
  latest: TelemetryPacket | null;
  lastSeenAt: number | null;
  online: boolean;
  sampleRateHz: number;
  rmsZ: number;
  peakZ: number;
  status: NodeStatus;
  /** Recent 3-axis dynamic vibration magnitudes (gravity removed), in g. */
  zWindow: number[];
  /** Slowly tracked static (gravity) vector per axis; null until the first sample. */
  zBaseline: [number, number, number] | null;
  /** Latest vertical vibration sample (dynamic part projected on the gravity direction, signed), in g. */
  dz: number;
  lastEventAt: number;
  /** Last severity written to the event log (rate limiting / hysteresis). */
  loggedStatus: NodeStatus;
}

export interface WaveformPoint {
  /** Shared synchronized timeline (ms, clock-offset corrected). */
  t: number;
  "NODE-1"?: number;
  "NODE-2"?: number;
  "NODE-3"?: number;
}

export interface BridgeEvent {
  id: string;
  timestamp: number;
  nodeId: NodeId | "SYSTEM";
  severity: Severity;
  message: string;
  peakG: number;
  driftMs: number;
  source: DataMode;
}

interface BridgeTelemetryState {
  mode: DataMode;
  scenario: Scenario;
  selectedNodeId: NodeId;
  nodes: Record<NodeId, NodeLiveState>;
  waveform: WaveformPoint[];
  events: BridgeEvent[];
  cameraResetToken: number;
  /** Live-mode SSE connection state. */
  streamStatus: "idle" | "connecting" | "open" | "error";

  setMode: (mode: DataMode) => void;
  setScenario: (scenario: Scenario) => void;
  selectNode: (nodeId: NodeId) => void;
  resetCamera: () => void;
  setStreamStatus: (status: BridgeTelemetryState["streamStatus"]) => void;
  ingest: (packets: TelemetryPacket[]) => void;
  refreshOnline: (now: number) => void;
  clearEvents: () => void;
}

function createNode(id: NodeId): NodeLiveState {
  return {
    id,
    latest: null,
    lastSeenAt: null,
    online: false,
    sampleRateHz: 0,
    rmsZ: 0,
    peakZ: 0,
    status: "Offline",
    zWindow: [],
    zBaseline: null,
    dz: 0,
    lastEventAt: 0,
    loggedStatus: "Offline",
  };
}

function createNodes(): Record<NodeId, NodeLiveState> {
  return { "NODE-1": createNode("NODE-1"), "NODE-2": createNode("NODE-2"), "NODE-3": createNode("NODE-3") };
}

let eventCounter = 0;

function makeEvent(event: Omit<BridgeEvent, "id">): BridgeEvent {
  eventCounter += 1;
  return { ...event, id: `${event.timestamp}-${eventCounter}` };
}

const SEVERITY_RANK: Record<NodeStatus, number> = { Offline: -1, Normal: 0, Warning: 1, Critical: 2 };

function statusMessage(nodeId: NodeId, next: Severity, previous: NodeStatus, scenario: Scenario, mode: DataMode) {
  const where = NODE_META[nodeId].label;
  if (next === "Critical") {
    if (mode === "simulator" && scenario === "Structural Damage (Mid-Span)" && nodeId === "NODE-2") {
      return `Damage signature at ${where}: Z-amplitude surge with modal frequency shift`;
    }
    return `Critical vibration at ${where}`;
  }
  if (next === "Warning") return `Elevated vibration at ${where}`;
  if (previous === "Offline") return `${nodeId} online at ${where}`;
  return `${where} back within normal limits`;
}

export const useBridgeTelemetryStore = create<BridgeTelemetryState>()((set, get) => ({
  mode: "simulator",
  scenario: "Normal Traffic",
  selectedNodeId: "NODE-2",
  nodes: createNodes(),
  waveform: [],
  events: [],
  cameraResetToken: 0,
  streamStatus: "idle",

  setMode: (mode) => {
    if (mode === get().mode) return;
    set((state) => ({
      mode,
      nodes: createNodes(),
      waveform: [],
      streamStatus: mode === "live-esp32" ? "connecting" : "idle",
      events: [
        makeEvent({
          timestamp: Date.now(),
          nodeId: "SYSTEM",
          severity: "Normal",
          message:
            mode === "simulator" ? "Switched to built-in simulator" : "Listening for ESP32 packets on /api/telemetry",
          peakG: 0,
          driftMs: 0,
          source: mode,
        }),
        ...state.events,
      ].slice(0, MAX_EVENTS),
    }));
  },

  setScenario: (scenario) => {
    if (scenario === get().scenario) return;
    set((state) => ({
      scenario,
      events: [
        makeEvent({
          timestamp: Date.now(),
          nodeId: "SYSTEM",
          severity: scenario === "Structural Damage (Mid-Span)" ? "Warning" : "Normal",
          message: `Simulator scenario: ${scenario}`,
          peakG: 0,
          driftMs: 0,
          source: "simulator",
        }),
        ...state.events,
      ].slice(0, MAX_EVENTS),
    }));
  },

  selectNode: (selectedNodeId) => set({ selectedNodeId }),
  resetCamera: () => set((state) => ({ cameraResetToken: state.cameraResetToken + 1 })),
  setStreamStatus: (streamStatus) => set({ streamStatus }),
  clearEvents: () => set({ events: [] }),

  ingest: (packets) => {
    if (packets.length === 0) return;
    const { nodes: prevNodes, waveform: prevWaveform, events: prevEvents, scenario, mode } = get();
    const now = Date.now();
    const nodes = { ...prevNodes };
    const waveform = [...prevWaveform];
    const newEvents: BridgeEvent[] = [];
    const touched = new Map<NodeId, TelemetryPacket[]>();
    // Gravity removal: each axis is high-passed with a slow moving average, so any mounting orientation reads ~0 g at
    // rest. `dyn` (3-axis magnitude) drives RMS/peak/status; `vertical` (projection on gravity) drives the waveform
    // and deck deflection.
    const baselines = new Map<NodeId, [number, number, number] | null>(
      NODE_IDS.map((id) => [id, prevNodes[id].zBaseline]),
    );
    const dyns = new Map<NodeId, number[]>();
    const verticals = new Map<NodeId, number[]>();

    const sorted = [...packets].sort((a, b) => a.timestampMs - b.timestampMs);
    for (const packet of sorted) {
      const list = touched.get(packet.nodeId) ?? [];
      list.push(packet);
      touched.set(packet.nodeId, list);

      // Place the sample on the shared, clock-offset-corrected timeline.
      const syncedT = packet.timestampMs - packet.clockOffsetMs;
      const previousBaseline = baselines.get(packet.nodeId) ?? null;
      const baseline: [number, number, number] = previousBaseline
        ? [
            previousBaseline[0] + BASELINE_ALPHA * (packet.ax - previousBaseline[0]),
            previousBaseline[1] + BASELINE_ALPHA * (packet.ay - previousBaseline[1]),
            previousBaseline[2] + BASELINE_ALPHA * (packet.az - previousBaseline[2]),
          ]
        : [packet.ax, packet.ay, packet.az];
      baselines.set(packet.nodeId, baseline);
      const dx = packet.ax - baseline[0];
      const dy = packet.ay - baseline[1];
      const dzAxis = packet.az - baseline[2];
      const gravity = Math.hypot(baseline[0], baseline[1], baseline[2]);
      const unit: [number, number, number] =
        gravity > 0.5 ? [baseline[0] / gravity, baseline[1] / gravity, baseline[2] / gravity] : [0, 0, 1];
      const vertical = Number((dx * unit[0] + dy * unit[1] + dzAxis * unit[2]).toFixed(4));
      const dz = vertical;
      const nodeDyns = dyns.get(packet.nodeId) ?? [];
      nodeDyns.push(Math.hypot(dx, dy, dzAxis));
      dyns.set(packet.nodeId, nodeDyns);
      const nodeVerticals = verticals.get(packet.nodeId) ?? [];
      nodeVerticals.push(vertical);
      verticals.set(packet.nodeId, nodeVerticals);
      let row: WaveformPoint | undefined;
      for (let i = waveform.length - 1; i >= Math.max(0, waveform.length - 6); i--) {
        const candidate = waveform[i];
        if (Math.abs(candidate.t - syncedT) <= SYNC_BUCKET_MS && candidate[packet.nodeId] === undefined) {
          row = candidate;
          waveform[i] = { ...candidate, [packet.nodeId]: dz };
          break;
        }
      }
      if (!row) waveform.push({ t: syncedT, [packet.nodeId]: dz });
    }

    for (const [nodeId, nodePackets] of touched) {
      const prev = nodes[nodeId];
      const nodeVerticals = verticals.get(nodeId) ?? [];
      const zWindow = [...prev.zWindow, ...(dyns.get(nodeId) ?? [])].slice(-ANALYSIS_WINDOW);
      const latest = nodePackets[nodePackets.length - 1];

      // Sample rate from device timestamps (exponentially smoothed).
      let sampleRateHz = prev.sampleRateHz;
      const firstTs = prev.latest?.timestampMs ?? nodePackets[0].timestampMs;
      const intervals = prev.latest ? nodePackets.length : nodePackets.length - 1;
      const span = latest.timestampMs - firstTs;
      if (intervals > 0 && span > 0) {
        const instant = (intervals * 1000) / span;
        sampleRateHz = sampleRateHz === 0 ? instant : sampleRateHz * 0.85 + instant * 0.15;
      }

      const rmsZ = rms(zWindow);
      const peakZ = peakAbs(zWindow);
      const driftMs = Math.abs(latest.clockOffsetMs);
      const status = zWindow.length >= 10 ? classifyNode({ rmsZ, peakZ, driftMs }) : "Normal";

      let { lastEventAt, loggedStatus } = prev;
      const escalated = SEVERITY_RANK[status] > SEVERITY_RANK[loggedStatus];
      if (status !== loggedStatus && (escalated || now - lastEventAt > EVENT_COOLDOWN_MS)) {
        newEvents.push(
          makeEvent({
            timestamp: latest.timestampMs > 1e12 ? latest.timestampMs : now,
            nodeId,
            severity: status,
            message: statusMessage(nodeId, status, loggedStatus, scenario, mode),
            peakG: Number(peakZ.toFixed(4)),
            driftMs: Number(driftMs.toFixed(3)),
            source: mode,
          }),
        );
        lastEventAt = now;
        loggedStatus = status;
      }

      nodes[nodeId] = {
        ...prev,
        latest,
        lastSeenAt: now,
        online: true,
        sampleRateHz,
        rmsZ,
        peakZ,
        status,
        zWindow,
        zBaseline: baselines.get(nodeId) ?? null,
        dz: nodeVerticals[nodeVerticals.length - 1] ?? 0,
        lastEventAt,
        loggedStatus,
      };
    }

    set({
      nodes,
      waveform: waveform.slice(-WAVEFORM_WINDOW),
      events: newEvents.length ? [...newEvents.reverse(), ...prevEvents].slice(0, MAX_EVENTS) : prevEvents,
    });
  },

  refreshOnline: (now) => {
    const { nodes, mode, events } = get();
    let changed = false;
    const next = { ...nodes };
    const newEvents: BridgeEvent[] = [];
    for (const id of NODE_IDS) {
      const node = nodes[id];
      const stale = node.lastSeenAt === null || now - node.lastSeenAt > OFFLINE_AFTER_MS;
      if (node.online && stale) {
        changed = true;
        next[id] = {
          ...node,
          online: false,
          status: "Offline",
          loggedStatus: "Offline",
          zWindow: [],
          zBaseline: null,
          dz: 0,
          rmsZ: 0,
          peakZ: 0,
          sampleRateHz: 0,
        };
        newEvents.push(
          makeEvent({
            timestamp: now,
            nodeId: id,
            severity: "Warning",
            message: `${id} stopped reporting (no packets for ${OFFLINE_AFTER_MS / 1000}s)`,
            peakG: 0,
            driftMs: node.latest ? Math.abs(node.latest.clockOffsetMs) : 0,
            source: mode,
          }),
        );
      }
    }
    if (changed) set({ nodes: next, events: [...newEvents, ...events].slice(0, MAX_EVENTS) });
  },
}));

/** Derived bridge-level metrics for the KPI row. */
export function selectBridgeSummary(state: Pick<BridgeTelemetryState, "nodes">) {
  const nodes = NODE_IDS.map((id) => state.nodes[id]);
  const online = nodes.filter((node) => node.online);
  const worstRms = Math.max(0, ...online.map((node) => node.rmsZ));
  const peakG = Math.max(0, ...online.map((node) => node.peakZ));
  const maxDriftMs = Math.max(0, ...online.map((node) => (node.latest ? Math.abs(node.latest.clockOffsetMs) : 0)));
  const criticalCount = online.filter((node) => node.status === "Critical").length;
  const warningCount = online.filter((node) => node.status === "Warning").length;
  // Only nodes that reported before and then dropped out count against health; never-seen nodes are "not deployed".
  const droppedCount = nodes.filter((node) => !node.online && node.lastSeenAt !== null).length;
  const score = online.length === 0 ? 0 : healthScore({ worstRms, offlineCount: droppedCount, criticalCount });

  return {
    onlineCount: online.length,
    totalCount: nodes.length,
    worstRms,
    peakG,
    maxDriftMs,
    criticalCount,
    warningCount,
    healthScore: score,
  };
}
