import { z } from "zod";

export const NODE_IDS = ["NODE-1", "NODE-2", "NODE-3"] as const;

export type NodeId = (typeof NODE_IDS)[number];

export const nodeIdSchema = z.enum(NODE_IDS);

/** Payload sent by each ESP32 node over the local LAN (POST /api/telemetry). */
export const telemetryPacketSchema = z.object({
  nodeId: nodeIdSchema,
  timestampMs: z.number().int().nonnegative(),
  clockOffsetMs: z.number().finite().min(-1000).max(1000),
  ax: z.number().finite().min(-16).max(16),
  ay: z.number().finite().min(-16).max(16),
  az: z.number().finite().min(-16).max(16),
});

export type TelemetryPacket = z.infer<typeof telemetryPacketSchema>;

/** A small batch, so firmware can buffer a few samples per request. */
export const telemetryBatchSchema = z.array(telemetryPacketSchema).min(1).max(200);

export type DataMode = "simulator" | "live-esp32";

export const SCENARIOS = ["Normal Traffic", "Heavy Load", "Structural Damage (Mid-Span)"] as const;

export type Scenario = (typeof SCENARIOS)[number];

export type Severity = "Normal" | "Warning" | "Critical";

export interface NodeMeta {
  id: NodeId;
  label: string;
  location: string;
  /** Position along the span, 0 = left abutment, 1 = right abutment. */
  spanRatio: number;
}

export const NODE_META: Record<NodeId, NodeMeta> = {
  "NODE-1": { id: "NODE-1", label: "Abutment A", location: "Left End (Abutment A)", spanRatio: 0.06 },
  "NODE-2": { id: "NODE-2", label: "Mid-Span", location: "Mid-Span (Center)", spanRatio: 0.5 },
  "NODE-3": { id: "NODE-3", label: "Abutment B", location: "Right End (Abutment B)", spanRatio: 0.94 },
};
