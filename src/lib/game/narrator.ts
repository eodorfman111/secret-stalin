export const NARRATOR_SPEAK_MS = 4000;
export const NARRATOR_PAUSE_MS = 4000;
export const NARRATOR_STEP_MS = NARRATOR_SPEAK_MS + NARRATOR_PAUSE_MS;

export function narratorLines(playerCount: number): string[] {
  return [
    "Everybody, go to sleep and close your eyes.",
    playerCount <= 6
      ? "Fascists and Stalin, open your eyes and look at each other."
      : "Fascists, open your eyes. Stalin, keep your eyes closed and raise your hand.",
    "Everybody, go back to sleep.",
    "Everybody, wake up!",
  ];
}

export function narratorProgress(startedAt: number, now: number, lineCount: number) {
  const elapsed = Math.max(0, now - startedAt);
  const step = Math.min(lineCount - 1, Math.floor(elapsed / NARRATOR_STEP_MS));
  const done = elapsed >= lineCount * NARRATOR_STEP_MS;
  return { step, done, elapsed };
}
