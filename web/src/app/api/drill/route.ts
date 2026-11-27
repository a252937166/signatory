import { clientIp, HOUR, overLimit } from "@/server/limits";
import { drillAvailable, drillBusy, liveDrill } from "@/server/drill";

/**
 * Runs the Q-Day drill for a visitor and streams each step as it is mined, one JSON object per
 * line. One drill runs at a time: the two treasuries are shared, and so is their story.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request) {
  if (!drillAvailable()) return fail("The live drill is not configured on this server. The recorded run is shown instead.", 503);
  if (drillBusy()) return fail("Another visitor is running the drill right now. It takes about fifteen seconds.", 409);
  if (overLimit(`drill:ip:${clientIp(request)}`, 5, HOUR)) return fail("The live drill is limited to five runs per visitor per hour.", 429);

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const write = (value: unknown) =>
        controller.enqueue(encoder.encode(JSON.stringify(value, (_k, v) => (typeof v === "bigint" ? v.toString() : v)) + "\n"));
      try {
        for await (const event of liveDrill()) write(event);
      } catch (error) {
        console.error("[drill]", error);
        write({
          type: "error",
          message:
            error instanceof Error && error.name === "RelayError"
              ? error.message
              : "The drill stopped: the network did not answer in time.",
        });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" },
  });
}
