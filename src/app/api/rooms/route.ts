import { cleanName } from "@/lib/auth";
import { GameError } from "@/lib/game/types";
import { clientKey, errorResponse, json, rateLimit } from "@/lib/http";
import { createRoom } from "@/lib/rooms";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    rateLimit(`create:${clientKey(request)}`, 20, 60_000);
    const body = (await request.json().catch(() => ({}))) as { name?: string };
    const name = cleanName(body.name);
    if (name.length < 1) throw new GameError("Enter a name");
    const room = await createRoom(name);
    return json(room);
  } catch (error) {
    return errorResponse(error);
  }
}
