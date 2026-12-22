import { randomInt } from "node:crypto";

export type Rng = () => number;

export function cryptoRng(): number {
  return randomInt(0, 1_000_000_000) / 1_000_000_000;
}

export function shuffle<T>(items: T[], rng: Rng = cryptoRng): T[] {
  const next = items.slice();
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

export function pick<T>(items: T[], rng: Rng = cryptoRng): T {
  if (items.length === 0) throw new Error("Cannot pick from an empty list");
  return items[Math.floor(rng() * items.length)]!;
}
