import type { Power, Role } from "./types";

export const ROLE_COUNTS: Record<number, { reformers: number; stalinists: number }> = {
  5: { reformers: 3, stalinists: 1 },
  6: { reformers: 4, stalinists: 1 },
  7: { reformers: 4, stalinists: 2 },
  8: { reformers: 5, stalinists: 2 },
  9: { reformers: 5, stalinists: 3 },
  10: { reformers: 6, stalinists: 3 },
};

export function powersForCount(playerCount: number): (Power | null)[] {
  if (playerCount <= 6) return [null, null, "peek", "execution", "execution"];
  if (playerCount <= 8) return [null, "investigate", "special", "execution", "execution"];
  return ["investigate", "investigate", "special", "execution", "execution"];
}

export function partyOf(role: Role): "reformer" | "stalinist" {
  return role === "reformer" ? "reformer" : "stalinist";
}

export function freshDeck(): ("reformer" | "stalinist")[] {
  return [...Array(6).fill("reformer"), ...Array(11).fill("stalinist")] as ("reformer" | "stalinist")[];
}

export const BOT_NAMES = [
  "Anya",
  "Boris",
  "Daria",
  "Ivan",
  "Katya",
  "Leonid",
  "Masha",
  "Nikolai",
  "Olga",
  "Pavel",
];
