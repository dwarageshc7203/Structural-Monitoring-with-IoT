import { getHubSnapshot, type ReceivedPacket, subscribe } from "@/server/telemetry-hub";

export const dynamic = "force-dynamic";

const HEARTBEAT_MS = 15_000;

/**
 * Server-Sent Events stream of ESP32 packets.
 * Events: `telemetry` (one packet), `snapshot` (latest packet per node on connect) and comment heartbeats.
 */
export function GET(request: Request) {
  const encoder = new TextEncoder();
  let cleanup = () => {
    // assigned once the stream starts
  };

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };

      send("retry: 2000\n\n");
      send(`event: snapshot\ndata: ${JSON.stringify(getHubSnapshot().latest)}\n\n`);

      const unsubscribe = subscribe((packet: ReceivedPacket) => {
        send(`event: telemetry\ndata: ${JSON.stringify(packet)}\n\n`);
      });
      const heartbeat = setInterval(() => send(`: heartbeat ${Date.now()}\n\n`), HEARTBEAT_MS);

      cleanup = () => {
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      request.signal.addEventListener("abort", () => cleanup(), { once: true });
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
