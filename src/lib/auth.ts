import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";

export function newId() {
  return randomUUID();
}

export function newToken() {
  return randomBytes(24).toString("hex");
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function tokensMatch(token: string, tokenHash: string | null) {
  if (!tokenHash) return false;
  const hashed = hashToken(token);
  const a = Buffer.from(hashed);
  const b = Buffer.from(tokenHash);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ";

export function newRoomCode() {
  const bytes = randomBytes(4);
  let code = "";
  for (let i = 0; i < 4; i += 1) code += CODE_ALPHABET[bytes[i]! % CODE_ALPHABET.length];
  return code;
}

export function cleanName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/\s+/g, " ").trim().slice(0, 18);
}

export function cleanCode(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
}
