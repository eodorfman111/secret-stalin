import { cleanCode } from "@/lib/auth";
import { GameError } from "@/lib/game/types";
import { errorResponse, readToken } from "@/lib/http";
import { readView, roomVersion } from "@/lib/rooms";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(request: Request, context: { params: Promise<{ code: string }> }) {
  try {
    const { code: raw } = await context.params;
    const code = cleanCode(raw);
    const token = readToken(request);
    if (!token) throw new GameError("Missing seat token", 401);
    await readView(code, token);

    const encoder = new TextEncoder();
    let closed = false;
    const stream = new ReadableStream({
      async start(controller) {
        const send = (event: string, data: unknown) => {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        };
        let last = -1;
        const started = Date.now();
        try {
          while (!closed && Date.now() - started < 20_000) {
            const version = await roomVersion(code);
            if (version !== last) {
              const view = await readView(code, token);
              send("state", view);
              last = version;
            } else {
              send("ping", { t: Date.now() });
            }
            await new Promise((resolve) => setTimeout(resolve, 450));
          }
        } catch (error) {
          const message = error instanceof GameError ? error.message : "Stream ended";
          send("error", { error: message });
        } finally {
          controller.close();
        }
      },
      cancel() {
        closed = true;
      },
    });

    return new Response(stream, {
      headers: {
        "content-type": "text/event-stream",
        "cache-control": "private, no-store",
        connection: "keep-alive",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
