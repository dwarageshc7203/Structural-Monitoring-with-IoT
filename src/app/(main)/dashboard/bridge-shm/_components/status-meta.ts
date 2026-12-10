import type { NodeStatus } from "@/stores/bridge-telemetry/bridge-telemetry-store";

export const statusMeta: Record<NodeStatus, { badgeClass: string; dotClass: string; ledHex: string }> = {
  Normal: {
    badgeClass:
      "border-green-200 bg-green-500/10 text-green-700 dark:border-green-900/40 dark:bg-green-500/15 dark:text-green-300",
    dotClass: "bg-green-500",
    ledHex: "#22c55e",
  },
  Warning: {
    badgeClass:
      "border-amber-200 bg-amber-500/10 text-amber-700 dark:border-amber-900/40 dark:bg-amber-500/15 dark:text-amber-300",
    dotClass: "bg-amber-500",
    ledHex: "#f59e0b",
  },
  Critical: {
    badgeClass: "border-destructive/20 bg-destructive/10 text-destructive",
    dotClass: "bg-red-500",
    ledHex: "#ef4444",
  },
  Offline: {
    badgeClass: "border-border bg-muted text-muted-foreground",
    dotClass: "bg-muted-foreground",
    ledHex: "#52525b",
  },
};
