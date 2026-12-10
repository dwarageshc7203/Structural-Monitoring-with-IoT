"use client";

import { Activity, Clock3, HeartPulse, Radio } from "lucide-react";
import { useShallow } from "zustand/react/shallow";

import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { THRESHOLDS } from "@/lib/bridge-telemetry/analysis";
import { selectBridgeSummary, useBridgeTelemetryStore } from "@/stores/bridge-telemetry/bridge-telemetry-store";

import { StatusBadge } from "./status-badge";

function healthLabel(score: number, onlineCount: number) {
  if (onlineCount === 0) return "Offline" as const;
  if (score >= 75) return "Normal" as const;
  if (score >= 50) return "Warning" as const;
  return "Critical" as const;
}

export function KpiCards() {
  const summary = useBridgeTelemetryStore(useShallow(selectBridgeSummary));
  const mode = useBridgeTelemetryStore((state) => state.mode);
  const health = healthLabel(summary.healthScore, summary.onlineCount);
  const driftOk = summary.maxDriftMs < THRESHOLDS.driftWarning;
  let driftStatus: "Offline" | "Normal" | "Warning" = driftOk ? "Normal" : "Warning";
  if (summary.onlineCount === 0) driftStatus = "Offline";

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
      <Card>
        <CardHeader>
          <CardDescription>Overall Bridge Health</CardDescription>
          <CardAction>
            <HeartPulse className="text-muted-foreground size-4" />
          </CardAction>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-3">
            <span className="text-3xl leading-none tracking-tight tabular-nums">
              {summary.onlineCount === 0 ? "—" : `${summary.healthScore.toFixed(0)}%`}
            </span>
            <StatusBadge status={health} />
          </div>
          <Progress value={summary.healthScore} aria-label="Bridge health score" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardDescription>Active Sensor Nodes</CardDescription>
          <CardAction>
            <Radio className="text-muted-foreground size-4" />
          </CardAction>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex items-center gap-3">
            <span className="text-3xl leading-none tracking-tight tabular-nums">
              {summary.onlineCount} / {summary.totalCount}
            </span>
            <Badge variant="outline">{summary.onlineCount === summary.totalCount ? "Online" : "Degraded"}</Badge>
          </div>
          <p className="text-muted-foreground text-sm">
            {mode === "simulator" ? "Built-in simulator" : "Live ESP32 over LAN"} ·{" "}
            <span className="text-foreground font-medium">{summary.warningCount + summary.criticalCount}</span> flagged
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardDescription>Max Clock Sync Drift</CardDescription>
          <CardAction>
            <Clock3 className="text-muted-foreground size-4" />
          </CardAction>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex items-center gap-3">
            <span className="text-3xl leading-none tracking-tight tabular-nums">
              {summary.maxDriftMs.toFixed(2)} <span className="text-muted-foreground text-base">ms</span>
            </span>
            <StatusBadge status={driftStatus} />
          </div>
          <p className="text-muted-foreground text-sm">
            M-Sync target{" "}
            <span className="text-foreground font-medium">&lt; {THRESHOLDS.driftWarning.toFixed(1)} ms</span> across all
            nodes
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardDescription>Peak Acceleration (dynamic)</CardDescription>
          <CardAction>
            <Activity className="text-muted-foreground size-4" />
          </CardAction>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex items-center gap-3">
            <span className="text-3xl leading-none tracking-tight tabular-nums">
              {summary.peakG.toFixed(3)} <span className="text-muted-foreground text-base">g</span>
            </span>
          </div>
          <p className="text-muted-foreground text-sm">
            Worst RMS <span className="text-foreground font-medium">{summary.worstRms.toFixed(4)} g</span> · last 1 s
            window
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
