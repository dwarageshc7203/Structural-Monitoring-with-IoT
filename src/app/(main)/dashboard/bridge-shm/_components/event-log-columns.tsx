"use client";

import type { ColumnDef } from "@tanstack/react-table";

import { Badge } from "@/components/ui/badge";
import type { DataTableFeatures } from "@/lib/data-table-features";
import type { BridgeEvent } from "@/stores/bridge-telemetry/bridge-telemetry-store";

import { StatusBadge } from "./status-badge";

function formatTimestamp(timestamp: number) {
  const date = new Date(timestamp);
  const ms = `${date.getMilliseconds()}`.padStart(3, "0");
  return `${date.toLocaleTimeString([], { hour12: false })}.${ms}`;
}

export const eventLogColumns: ColumnDef<DataTableFeatures, BridgeEvent>[] = [
  {
    id: "search",
    accessorFn: (row) => `${row.nodeId} ${row.message} ${row.severity}`,
    filterFn: "includesString",
    enableHiding: true,
  },
  {
    accessorKey: "timestamp",
    header: "Timestamp",
    cell: ({ row }) => (
      <div className="grid gap-0.5">
        <span className="font-mono text-xs tabular-nums">{formatTimestamp(row.original.timestamp)}</span>
        <span className="text-muted-foreground text-xs">{new Date(row.original.timestamp).toLocaleDateString()}</span>
      </div>
    ),
  },
  {
    accessorKey: "nodeId",
    header: "Node",
    filterFn: "equalsString",
    cell: ({ row }) => (
      <Badge variant="outline" className="font-mono">
        {row.original.nodeId}
      </Badge>
    ),
  },
  {
    accessorKey: "severity",
    header: "Severity",
    filterFn: "equalsString",
    cell: ({ row }) => <StatusBadge status={row.original.severity} />,
  },
  {
    accessorKey: "message",
    header: "Event",
    cell: ({ row }) => (
      <div className="grid min-w-56 gap-0.5">
        <span className="text-sm">{row.original.message}</span>
        <span className="text-muted-foreground text-xs">
          {row.original.source === "simulator" ? "Simulator" : "Live ESP32"}
        </span>
      </div>
    ),
  },
  {
    accessorKey: "peakG",
    header: () => <div className="text-right">Peak (g)</div>,
    cell: ({ row }) => (
      <div className="text-right font-mono text-sm tabular-nums">
        {row.original.peakG ? row.original.peakG.toFixed(4) : "—"}
      </div>
    ),
  },
  {
    accessorKey: "driftMs",
    header: () => <div className="text-right">Clock drift (ms)</div>,
    cell: ({ row }) => (
      <div className="text-right font-mono text-sm tabular-nums">
        {row.original.driftMs ? row.original.driftMs.toFixed(3) : "—"}
      </div>
    ),
  },
];
