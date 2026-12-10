import { NODE_IDS, NODE_META, type NodeId, type Scenario, type TelemetryPacket } from "./schema";

/** Simulated sensor sample rate shown in the inspector (ESP32 + accelerometer at 100 Hz). */
export const SIM_SAMPLE_RATE_HZ = 100;

/** UI tick rate of the simulator (~25 Hz). */
export const SIM_TICK_MS = 40;

interface ScenarioProfile {
  /** First bending mode frequency of the deck (Hz). */
  baseFrequencyHz: number;
  /** Mid-span modal amplitude (g). */
  amplitudeG: number;
  /** White-noise floor (g). */
  noiseG: number;
  /** Additional NODE-2 behaviour for the damage case. */
  damage?: { amplitudeGain: number; frequencyShiftHz: number };
}

export const SCENARIO_PROFILES: Record<Scenario, ScenarioProfile> = {
  "Normal Traffic": { baseFrequencyHz: 3.2, amplitudeG: 0.018, noiseG: 0.004 },
  "Heavy Load": { baseFrequencyHz: 2.9, amplitudeG: 0.045, noiseG: 0.007 },
  "Structural Damage (Mid-Span)": {
    baseFrequencyHz: 3.2,
    amplitudeG: 0.022,
    noiseG: 0.006,
    damage: { amplitudeGain: 5, frequencyShiftHz: -0.7 },
  },
};

function gaussian() {
  // Box–Muller transform
  const u = 1 - Math.random();
  const v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Per-node M-Sync residual offsets: mean-reverting jitter around a small bias, always under 1 ms. */
const clockBias: Record<NodeId, number> = { "NODE-1": 0.12, "NODE-2": 0.31, "NODE-3": 0.22 };
const clockState: Record<NodeId, number> = { ...clockBias };

function nextClockOffset(nodeId: NodeId) {
  const current = clockState[nodeId];
  const next = current + 0.05 * (clockBias[nodeId] - current) + gaussian() * 0.015;
  clockState[nodeId] = Math.max(0.02, Math.min(0.95, next));
  return Number(clockState[nodeId].toFixed(3));
}

/**
 * Generates one synchronized sample per node at time `tMs` (shared timeline).
 * The deck is modelled as a simply supported beam: modal shape sin(πx) maximises Z motion at mid-span.
 */
export function simulateFrame(scenario: Scenario, tMs: number): TelemetryPacket[] {
  const profile = SCENARIO_PROFILES[scenario];
  const t = tMs / 1000;
  // Slowly varying traffic envelope so the waveform "breathes".
  const traffic = 0.7 + 0.3 * Math.sin(2 * Math.PI * 0.08 * t) + 0.15 * Math.sin(2 * Math.PI * 0.23 * t);

  return NODE_IDS.map((nodeId) => {
    const { spanRatio } = NODE_META[nodeId];
    const modeShape = Math.sin(Math.PI * spanRatio);
    let amplitude = profile.amplitudeG * traffic * Math.max(modeShape, 0.25);
    let frequency = profile.baseFrequencyHz;
    let noise = profile.noiseG;

    if (profile.damage && nodeId === "NODE-2") {
      // Damaged mid-span responds strongly regardless of the traffic envelope.
      amplitude = profile.amplitudeG * profile.damage.amplitudeGain * (0.85 + 0.15 * traffic);
      frequency += profile.damage.frequencyShiftHz;
      noise *= 2;
    }

    const second = 0.25 * amplitude * Math.sin(2 * Math.PI * frequency * 2.7 * t + 1.1);
    const dz = amplitude * Math.sin(2 * Math.PI * frequency * t) + second + gaussian() * noise;

    return {
      nodeId,
      timestampMs: Math.round(tMs),
      clockOffsetMs: nextClockOffset(nodeId),
      ax: Number((gaussian() * noise * 0.6 + 0.004 * Math.sin(2 * Math.PI * 1.3 * t)).toFixed(4)),
      ay: Number((gaussian() * noise * 0.8 + 0.3 * amplitude * Math.sin(2 * Math.PI * 1.7 * t)).toFixed(4)),
      az: Number((1 + dz).toFixed(4)),
    };
  });
}
