import { NextResponse } from "next/server";

import { telemetryBatchSchema, telemetryPacketSchema } from "@/lib/bridge-telemetry/schema";
import { getHubSnapshot, publishPacket } from "@/server/telemetry-hub";

export const dynamic = "force-dynamic";

/**
 * Ingests accelerometer packets from ESP32 nodes on the local LAN.
 * Accepts a single packet or an array of packets (batch upload).
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Request body must be valid JSON." }, { status: 400 });
  }

  const parsed = Array.isArray(body) ? telemetryBatchSchema.safeParse(body) : telemetryPacketSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: "Invalid telemetry packet.",
        issues: parsed.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
      },
      { status: 422 },
    );
  }

  const packets = Array.isArray(parsed.data) ? parsed.data : [parsed.data];
  for (const packet of packets) publishPacket(packet);

  const { subscribers } = getHubSnapshot();
  // serverTimeMs lets nodes align their clocks to the laptop (NTP-style) with no internet.
  return NextResponse.json(
    { ok: true, accepted: packets.length, subscribers, serverTimeMs: Date.now() },
    { status: 202 },
  );
}

/** Quick health check: last packet per node and number of connected dashboards. */
export function GET() {
  return NextResponse.json({ ok: true, serverTimeMs: Date.now(), ...getHubSnapshot() });
}
