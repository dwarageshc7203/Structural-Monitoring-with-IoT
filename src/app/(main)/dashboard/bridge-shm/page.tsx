import type { Metadata } from "next";

import { BridgeTwinCard } from "./_components/bridge-twin-card";
import { EventLog } from "./_components/event-log";
import { KpiCards } from "./_components/kpi-cards";
import { NodeInspector } from "./_components/node-inspector";
import { TelemetryPipeline } from "./_components/telemetry-pipeline";
import { VibrationWaveformChart } from "./_components/vibration-waveform-chart";

export const metadata: Metadata = {
  title: "Bridge SHM · Live Digital Twin",
  description:
    "IoT-based structural health monitoring and damage detection of bridges using synchronized vibration analysis.",
};

export default function Page() {
  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <TelemetryPipeline />
      <section className="space-y-1">
        <h1 className="text-3xl tracking-tight">Bridge Structural Health Monitoring</h1>
        <p className="text-muted-foreground text-sm">
          Synchronized vibration analysis from three ESP32 accelerometer nodes · Abutment A, Mid-Span and Abutment B.
        </p>
      </section>
      <KpiCards />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <BridgeTwinCard />
        <NodeInspector />
      </div>
      <VibrationWaveformChart />
      <EventLog />
    </div>
  );
}
