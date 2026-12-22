import { cleanCode, cleanName } from "@/lib/auth";
import { GameError } from "@/lib/game/types";
import { clientKey, errorResponse, json, rateLimit } from "@/lib/http";
import { joinRoom } from "@/lib/rooms";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ code: string }> }) {
  try {
    rateLimit(`join:${clientKey(request)}`, 40, 60_000);
    const { code: raw } = await context.params;
    const code = cleanCode(raw);
    if (![4,6].includes(code.length)) throw new GameError("Enter a 6-letter room code");
    const body = (await request.json().catch(() => ({}))) as { name?: string; board?: boolean };
    const board = Boolean(body.board);
    const name = cleanName(body.name);
    if (!board && name.length < 1) throw new GameError("Enter a name");
    const joined = await joinRoom(code, name, board);
    return json({ code, ...joined });
  } catch (error) {
    return errorResponse(error);
  }
}
