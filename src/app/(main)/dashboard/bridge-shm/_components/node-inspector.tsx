"use client";

import { Cpu } from "lucide-react";

import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NODE_IDS, NODE_META, type NodeId } from "@/lib/bridge-telemetry/schema";
import { useBridgeTelemetryStore } from "@/stores/bridge-telemetry/bridge-telemetry-store";

import { StatusBadge } from "./status-badge";

function formatG(value: number | undefined, digits = 4) {
  if (value === undefined) return "—";
  return `${value >= 0 ? "+" : ""}${value.toFixed(digits)}`;
}

function Metric({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="bg-muted/40 rounded-lg border px-3 py-2.5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="mt-1 font-mono text-lg leading-none tabular-nums">
        {value}
        {unit ? <span className="text-muted-foreground ml-1 text-xs">{unit}</span> : null}
      </dd>
    </div>
  );
}

export function NodeInspector() {
  const selectedNodeId = useBridgeTelemetryStore((state) => state.selectedNodeId);
  const node = useBridgeTelemetryStore((state) => state.nodes[state.selectedNodeId]);
  const selectNode = useBridgeTelemetryStore((state) => state.selectNode);
  const meta = NODE_META[selectedNodeId];
  const latest = node.latest;

  return (
    <Card id="sensor-nodes" className="min-w-0 scroll-mt-16 xl:col-span-4">
      <CardHeader className="border-b">
        <CardTitle className="leading-none">Selected Node Inspector</CardTitle>
        <CardDescription>ESP32 + 3-axis accelerometer</CardDescription>
        <CardAction>
          <StatusBadge status={node.status} />
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Tabs value={selectedNodeId} onValueChange={(value) => selectNode(value as NodeId)}>
          <TabsList className="w-full">
            {NODE_IDS.map((id) => (
              <TabsTrigger key={id} value={id} className="font-mono text-xs">
                {id}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="flex items-start gap-3">
          <div className="bg-muted flex size-10 shrink-0 items-center justify-center rounded-lg border">
            <Cpu className="size-5" />
          </div>
          <div className="min-w-0">
            <p className="font-medium">{meta.location}</p>
            <p className="text-muted-foreground text-xs">
              {node.online && node.lastSeenAt
                ? `Last packet ${new Date(node.lastSeenAt).toLocaleTimeString()}`
                : "Waiting for packets…"}
            </p>
          </div>
        </div>

        <section aria-label="Live acceleration">
          <h3 className="text-muted-foreground mb-2 text-xs font-medium tracking-wide uppercase">
            Live acceleration (g)
          </h3>
          <dl className="grid grid-cols-3 gap-2">
            <Metric label="ax" value={formatG(latest?.ax)} />
            <Metric label="ay" value={formatG(latest?.ay)} />
            <Metric label="az" value={formatG(latest?.az)} />
          </dl>
        </section>

        <Separator />

        <dl className="grid grid-cols-2 gap-2">
          <Metric label="RMS vibration (3-axis)" value={node.rmsZ.toFixed(4)} unit="g" />
          <Metric label="Vertical vibration now" value={latest ? formatG(node.dz) : "—"} unit="g" />
          <Metric
            label="Clock offset (M-Sync)"
            value={latest ? Math.abs(latest.clockOffsetMs).toFixed(3) : "—"}
            unit="ms"
          />
          <Metric label="Sampling rate" value={node.sampleRateHz ? node.sampleRateHz.toFixed(1) : "—"} unit="Hz" />
        </dl>
      </CardContent>
    </Card>
  );
}
