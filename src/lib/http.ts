import { GameError } from "./game/types";

export function json(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}

export function errorResponse(error: unknown) {
  if (error instanceof GameError) return json({ error: error.message }, error.status);
  console.error(error);
  return json({ error: "Something went wrong" }, 500);
}

export function readToken(request: Request): string {
  const header = request.headers.get("x-player-token")?.trim() ?? "";
  if (header) return header;
  const url = new URL(request.url);
  return url.searchParams.get("token")?.trim() ?? "";
}

const hits = new Map<string, { count: number; reset: number }>();

export function rateLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const current = hits.get(key);
  if (!current || current.reset < now) {
    hits.set(key, { count: 1, reset: now + windowMs });
    return;
  }
  current.count += 1;
  if (current.count > limit) throw new GameError("Too many requests. Wait a moment.", 429);
}

export function clientKey(request: Request) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}
