"use client";

import { useEffect } from "react";

import { type TelemetryPacket, telemetryPacketSchema } from "@/lib/bridge-telemetry/schema";
import { SIM_SAMPLE_RATE_HZ, SIM_TICK_MS, simulateFrame } from "@/lib/bridge-telemetry/simulator";
import { useBridgeTelemetryStore } from "@/stores/bridge-telemetry/bridge-telemetry-store";

const SAMPLE_STEP_MS = 1000 / SIM_SAMPLE_RATE_HZ;
/** Live packets are buffered and flushed to the store at the same ~25 Hz UI rate as the simulator. */
const LIVE_FLUSH_MS = SIM_TICK_MS;

/**
 * Drives the telemetry store: either the built-in simulator or the SSE stream fed by ESP32 nodes.
 * Renders nothing.
 */
export function TelemetryPipeline() {
  const mode = useBridgeTelemetryStore((state) => state.mode);
  const scenario = useBridgeTelemetryStore((state) => state.scenario);

  useEffect(() => {
    if (mode !== "simulator") return;

    const { ingest } = useBridgeTelemetryStore.getState();
    let cursor = Date.now();

    const timer = window.setInterval(() => {
      const now = Date.now();
      // Tab was in the background: skip ahead instead of replaying a long backlog.
      if (now - cursor > 1000) cursor = now - SIM_TICK_MS;

      const packets: TelemetryPacket[] = [];
      while (cursor + SAMPLE_STEP_MS <= now) {
        cursor += SAMPLE_STEP_MS;
        packets.push(...simulateFrame(scenario, cursor));
      }
      ingest(packets);
    }, SIM_TICK_MS);

    return () => window.clearInterval(timer);
  }, [mode, scenario]);

  useEffect(() => {
    if (mode !== "live-esp32") return;

    const { ingest, refreshOnline, setStreamStatus } = useBridgeTelemetryStore.getState();
    let buffer: TelemetryPacket[] = [];
    const source = new EventSource("/api/telemetry/stream");
    setStreamStatus("connecting");

    source.onopen = () => setStreamStatus("open");
    source.onerror = () => setStreamStatus(source.readyState === EventSource.CLOSED ? "error" : "connecting");
    source.addEventListener("telemetry", (event) => {
      try {
        const parsed = telemetryPacketSchema.safeParse(JSON.parse((event as MessageEvent<string>).data));
        if (parsed.success) buffer.push(parsed.data);
      } catch {
        // ignore malformed frames
      }
    });

    const flush = window.setInterval(() => {
      if (buffer.length > 0) {
        const batch = buffer;
        buffer = [];
        ingest(batch);
      }
    }, LIVE_FLUSH_MS);
    const online = window.setInterval(() => refreshOnline(Date.now()), 1000);

    return () => {
      source.close();
      window.clearInterval(flush);
      window.clearInterval(online);
      setStreamStatus("idle");
    };
  }, [mode]);

  return null;
}
