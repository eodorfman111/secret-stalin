"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { narratorLines, narratorProgress } from "@/lib/game/narrator";
import type { ClientView } from "@/lib/game/types";
import { isMuted, unlockAudio, unlockSpeech } from "./Stage";

function speakLine(text: string) {
  if (typeof window === "undefined" || isMuted() || !window.speechSynthesis) return false;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.96;
    utterance.pitch = 0.92;
    window.speechSynthesis.resume();
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function NightPhase({
  view,
  busy,
  onAct,
}: {
  view: ClientView;
  busy?: boolean;
  onAct: (body: Record<string, unknown>) => void;
}) {
  const lines = useMemo(() => narratorLines(view.startingCount || view.players.length), [view.startingCount, view.players.length]);
  const [now, setNow] = useState(Date.now());
  const [playHere, setPlayHere] = useState(Boolean(view.you?.isHost || view.you?.kind === "board"));
  const finished = useRef(false);
  const spoken = useRef(-1);
  const act = useRef(onAct);
  act.current = onAct;
  const allReady = view.nightReadyCount >= view.nightNeeded;
  const host = Boolean(view.you?.isHost);
  const progress = view.nightStartedAt ? narratorProgress(view.nightStartedAt, now, lines.length) : null;

  useEffect(() => {
    if (!view.nightStartedAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [view.nightStartedAt]);

  useEffect(() => {
    finished.current = false;
    spoken.current = -1;
  }, [view.nightStartedAt]);

  useEffect(() => {
    if (!progress || progress.done) return;
    if (spoken.current === progress.step) return;
    spoken.current = progress.step;
    if (playHere) speakLine(lines[progress.step]!);
  }, [progress, playHere, lines]);

  useEffect(() => {
    if (!progress?.done || !host || finished.current || busy) return;
    finished.current = true;
    window.speechSynthesis?.cancel();
    act.current({ type: "finish_night" });
  }, [progress?.done, host, busy]);

  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  return (
    <section className="panel night-panel">
      <h2>Night</h2>
      {view.you?.kind === "player" && !view.nightReady ? (
        <button className="primary" disabled={busy} onClick={() => onAct({ type: "ack_night" })}>
          I’ve checked my role
        </button>
      ) : (
        <p className="muted">
          {allReady ? "Everyone has checked their role." : `Waiting for role checks · ${view.nightReadyCount}/${view.nightNeeded}`}
        </p>
      )}

      {view.revealMode === "in_person" && allReady ? (
        <>
          <p>Close your eyes and run the night in person. Fascists look for each other without using the phones.</p>
          {host ? (
            <button className="primary" disabled={busy} onClick={() => onAct({ type: "finish_night" })}>
              Begin Round 1
            </button>
          ) : (
            <p className="muted">Waiting for the host to begin Round 1.</p>
          )}
        </>
      ) : null}

      {view.revealMode === "narrator" && allReady ? (
        <div className="narrator">
          <p className="eyebrow">Virtual Narrator</p>
          <p className="narrator-step">
            {progress ? `Step ${Math.min(progress.step + 1, lines.length)} / ${lines.length}` : "Ready when the table is quiet."}
          </p>
          <p className="narrator-line" aria-live="polite">
            {progress ? lines[progress.step] : "The narrator will call the night after Start."}
          </p>
          <label className="narrator-speak">
            <input type="checkbox" checked={playHere} onChange={(e) => setPlayHere(e.target.checked)} />
            Play Narrator on this device
          </label>
          {host ? (
            <div className="row">
              <button
                className="primary"
                disabled={busy}
                onClick={() => {
                  setPlayHere(true);
                  void unlockAudio();
                  unlockSpeech();
                  onAct({ type: "start_narrator" });
                }}
              >
                {view.nightStartedAt ? "Replay" : "Start"}
              </button>
              <button disabled={busy} onClick={() => onAct({ type: "finish_night" })}>
                Skip
              </button>
            </div>
          ) : (
            <p className="muted">The host starts the narrator. Turn on playback here if this phone should speak.</p>
          )}
        </div>
      ) : null}
    </section>
  );
}
