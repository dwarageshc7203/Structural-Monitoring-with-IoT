"use client";

import dynamic from "next/dynamic";

import { Cpu, RotateCcw, Wifi } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { type DataMode, SCENARIOS, type Scenario } from "@/lib/bridge-telemetry/schema";
import { useBridgeTelemetryStore } from "@/stores/bridge-telemetry/bridge-telemetry-store";

const Bridge3DView = dynamic(() => import("./bridge-3d-view").then((mod) => mod.Bridge3DView), {
  ssr: false,
  loading: () => <Skeleton className="size-full rounded-lg" />,
});

const streamLabel = {
  idle: "Idle",
  connecting: "Connecting…",
  open: "SSE connected",
  error: "Stream error",
} as const;

export function BridgeTwinCard() {
  const mode = useBridgeTelemetryStore((state) => state.mode);
  const scenario = useBridgeTelemetryStore((state) => state.scenario);
  const streamStatus = useBridgeTelemetryStore((state) => state.streamStatus);
  const setMode = useBridgeTelemetryStore((state) => state.setMode);
  const setScenario = useBridgeTelemetryStore((state) => state.setScenario);
  const resetCamera = useBridgeTelemetryStore((state) => state.resetCamera);

  return (
    <Card className="min-w-0 xl:col-span-8">
      <CardHeader className="border-b has-data-[slot=card-action]:grid-cols-1 md:has-data-[slot=card-action]:grid-cols-[1fr_auto]">
        <CardTitle className="leading-none">Live Bridge Digital Twin</CardTitle>
        <CardDescription>Drag to orbit, scroll to zoom, click a node to inspect it.</CardDescription>
        <CardAction className="col-start-1 row-start-auto flex w-full flex-wrap gap-2 justify-self-stretch md:col-start-2 md:row-span-2 md:row-start-1 md:w-auto md:justify-end md:justify-self-end">
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            spacing={0}
            value={mode}
            onValueChange={(value) => {
              if (value) setMode(value as DataMode);
            }}
            aria-label="Data source"
          >
            <ToggleGroupItem value="simulator" aria-label="Built-in simulator">
              <Cpu /> Simulator
            </ToggleGroupItem>
            <ToggleGroupItem value="live-esp32" aria-label="Live ESP32 stream">
              <Wifi /> Live ESP32
            </ToggleGroupItem>
          </ToggleGroup>
          <Select
            value={scenario}
            onValueChange={(value) => setScenario(value as Scenario)}
            disabled={mode !== "simulator"}
          >
            <SelectTrigger size="sm" className="w-64" aria-label="Simulator scenario">
              <SelectValue />
            </SelectTrigger>
            <SelectContent position="popper" align="end">
              <SelectGroup>
                {SCENARIOS.map((item) => (
                  <SelectItem key={item} value={item}>
                    {item}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={resetCamera}>
            <RotateCcw /> Reset Camera
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="relative">
        <div className="bg-muted/30 relative h-[420px] overflow-hidden rounded-lg border md:h-[480px]">
          <Bridge3DView />
          <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap gap-2">
            <Badge variant="outline" className="bg-background/80 backdrop-blur-sm">
              {mode === "simulator" ? `Simulator · ${scenario}` : `Live ESP32 · ${streamLabel[streamStatus]}`}
            </Badge>
          </div>
          <div className="text-muted-foreground bg-background/80 pointer-events-none absolute right-3 bottom-3 rounded-md border px-2 py-1 text-[11px] backdrop-blur-sm">
            Deck deflection exaggerated for visibility
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
