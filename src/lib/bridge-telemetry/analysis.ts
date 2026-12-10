import type { Severity } from "./schema";

export const THRESHOLDS = {
  /** Dynamic Z-axis RMS (g) above which a node is flagged. */
  rmsWarning: 0.03,
  rmsCritical: 0.055,
  /** Absolute dynamic Z peak (g). */
  peakWarning: 0.08,
  peakCritical: 0.16,
  /** M-Sync clock offset (ms). */
  driftWarning: 1,
  driftCritical: 2.5,
} as const;

export function rms(values: readonly number[]) {
  if (values.length === 0) return 0;
  let sum = 0;
  for (const value of values) sum += value * value;
  return Math.sqrt(sum / values.length);
}

export function peakAbs(values: readonly number[]) {
  let peak = 0;
  for (const value of values) peak = Math.max(peak, Math.abs(value));
  return peak;
}

export function classifyNode({ rmsZ, peakZ, driftMs }: { rmsZ: number; peakZ: number; driftMs: number }): Severity {
  if (rmsZ >= THRESHOLDS.rmsCritical || peakZ >= THRESHOLDS.peakCritical || driftMs >= THRESHOLDS.driftCritical) {
    return "Critical";
  }
  if (rmsZ >= THRESHOLDS.rmsWarning || peakZ >= THRESHOLDS.peakWarning || driftMs >= THRESHOLDS.driftWarning) {
    return "Warning";
  }
  return "Normal";
}

/** Health score: 100 at rest, falling with the worst node's vibration energy and offline nodes. */
export function healthScore({
  worstRms,
  offlineCount,
  criticalCount,
}: {
  worstRms: number;
  offlineCount: number;
  criticalCount: number;
}) {
  const vibrationPenalty = Math.min(60, (worstRms / THRESHOLDS.rmsCritical) * 35);
  const offlinePenalty = offlineCount * 15;
  const criticalPenalty = criticalCount > 0 ? 15 : 0;
  return Math.max(0, Math.min(100, 100 - vibrationPenalty - offlinePenalty - criticalPenalty));
}
