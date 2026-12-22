import { cleanCode } from "@/lib/auth";
import { GameError } from "@/lib/game/types";
import { errorResponse, json, readToken } from "@/lib/http";
import { applyAction } from "@/lib/rooms";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ code: string }> }) {
  try {
    const { code: raw } = await context.params;
    const code = cleanCode(raw);
    const token = readToken(request);
    if (!token) throw new GameError("Missing seat token", 401);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const view = await applyAction(code, token, body);
    return json(view);
  } catch (error) {
    return errorResponse(error);
  }
}
