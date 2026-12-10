"use client";

import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";

import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { NODE_IDS, NODE_META } from "@/lib/bridge-telemetry/schema";
import { useBridgeTelemetryStore, WAVEFORM_WINDOW } from "@/stores/bridge-telemetry/bridge-telemetry-store";

const chartConfig = {
  "NODE-1": {
    label: `NODE-1 · ${NODE_META["NODE-1"].label}`,
    theme: { light: "var(--color-sky-500)", dark: "var(--color-sky-400)" },
  },
  "NODE-2": {
    label: `NODE-2 · ${NODE_META["NODE-2"].label}`,
    theme: { light: "var(--color-violet-500)", dark: "var(--color-violet-400)" },
  },
  "NODE-3": {
    label: `NODE-3 · ${NODE_META["NODE-3"].label}`,
    theme: { light: "var(--color-teal-500)", dark: "var(--color-teal-400)" },
  },
} satisfies ChartConfig;

export function VibrationWaveformChart() {
  const waveform = useBridgeTelemetryStore((state) => state.waveform);
  const latestT = waveform.length > 0 ? waveform[waveform.length - 1].t : 0;

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="leading-none">Synchronized Vibration Waveform</CardTitle>
        <CardDescription>
          Dynamic acceleration (gravity removed, any mounting orientation) on a shared, clock-offset-corrected timeline
          · last {WAVEFORM_WINDOW} samples
        </CardDescription>
        <CardAction className="text-muted-foreground font-mono text-xs tabular-nums">{waveform.length} pts</CardAction>
      </CardHeader>
      <CardContent>
        <ChartContainer config={chartConfig} className="aspect-auto h-72 w-full" aria-label="Vibration waveform">
          <LineChart data={waveform} margin={{ left: 4, right: 12, top: 8 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis
              dataKey="t"
              type="number"
              domain={["dataMin", "dataMax"]}
              tickLine={false}
              axisLine={false}
              minTickGap={40}
              tickFormatter={(value: number) => `${((value - latestT) / 1000).toFixed(2)}s`}
            />
            <YAxis
              width={56}
              tickLine={false}
              axisLine={false}
              domain={["auto", "auto"]}
              tickFormatter={(value: number) => value.toFixed(3)}
            />
            <ChartTooltip
              isAnimationActive={false}
              content={
                <ChartTooltipContent
                  indicator="line"
                  labelFormatter={(_, payload) => {
                    const t = payload?.[0]?.payload?.t as number | undefined;
                    return t === undefined ? "" : `t = ${((t - latestT) / 1000).toFixed(3)} s`;
                  }}
                />
              }
            />
            <ChartLegend content={<ChartLegendContent />} />
            {NODE_IDS.map((id) => (
              <Line
                key={id}
                dataKey={id}
                type="monotone"
                stroke={`var(--color-${id})`}
                strokeWidth={id === "NODE-2" ? 2 : 1.5}
                dot={false}
                connectNulls
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
