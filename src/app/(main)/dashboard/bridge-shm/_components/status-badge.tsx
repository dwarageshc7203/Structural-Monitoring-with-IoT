import { cn } from "cn";

import { Badge } from "@/components/ui/badge";
import type { NodeStatus } from "@/stores/bridge-telemetry/bridge-telemetry-store";

import { statusMeta } from "./status-meta";

export function StatusBadge({ status, className }: { status: NodeStatus; className?: string }) {
  const meta = statusMeta[status];

  return (
    <Badge variant="outline" className={cn("gap-1.5 border font-medium", meta.badgeClass, className)}>
      <span className={cn("size-1.5 rounded-full", meta.dotClass, status === "Critical" && "animate-pulse")} />
      {status}
    </Badge>
  );
}
