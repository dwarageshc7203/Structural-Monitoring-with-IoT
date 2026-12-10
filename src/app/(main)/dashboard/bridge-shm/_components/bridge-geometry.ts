import { NODE_META, type NodeId } from "@/lib/bridge-telemetry/schema";

/** Scene units: 1 unit ≈ 1 m (scaled stylized model). */
export const SPAN = 12;
export const DECK_WIDTH = 3.2;
export const DECK_THICKNESS = 0.35;
export const TRUSS_HEIGHT = 1.4;
export const ABUTMENT_X = SPAN / 2 + 0.6;

/** Visual exaggeration: metres of deck deflection per g of dynamic Z acceleration. */
export const DEFLECTION_SCALE = 2.6;

/** Mutable per-frame motion state shared by every animated piece of the bridge. */
export interface BridgeMotion {
  /** Smoothed mid-span vertical displacement (scene units). */
  mid: number;
  /** Smoothed |dynamic Z| per node, used for LED / board pulses. */
  pulse: Record<NodeId, number>;
}

export function createBridgeMotion(): BridgeMotion {
  return { mid: 0, pulse: { "NODE-1": 0, "NODE-2": 0, "NODE-3": 0 } };
}

/** First bending mode of a simply supported span: zero at the abutments, maximum at mid-span. */
export function deflectionAt(x: number, motion: BridgeMotion) {
  const u = (x + SPAN / 2) / SPAN;
  if (u <= 0 || u >= 1) return 0;
  return motion.mid * Math.sin(Math.PI * u);
}

export function nodeX(nodeId: NodeId) {
  return -SPAN / 2 + NODE_META[nodeId].spanRatio * SPAN;
}
