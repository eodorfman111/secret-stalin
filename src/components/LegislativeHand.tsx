"use client";

import { useRef, useState, type PointerEvent } from "react";
import type { Policy } from "@/lib/game/types";
import { sfxSelect, sfxWhoosh } from "./Stage";

function policyLabel(policy: Policy) {
  return policy === "reformer" ? "Liberal" : "Fascist";
}

export function LegislativeHand({
  cards,
  mode,
  busy,
  veto,
  incoming,
  onConfirm,
  onVeto,
}: {
  cards: Policy[];
  mode: "pass" | "enact";
  busy?: boolean;
  veto?: boolean;
  incoming?: boolean;
  onConfirm: (index: number) => void;
  onVeto?: () => void;
}) {
  const [choice, setChoice] = useState<number | null>(null);
  const [flying, setFlying] = useState(false);
  const drag = useRef<{ id: number; y: number; x: number; active: boolean } | null>(null);
  const surface = useRef<HTMLDivElement | null>(null);
  const ready = choice !== null;

  function resetDrag() {
    drag.current = null;
    const el = surface.current;
    if (!el) return;
    el.style.removeProperty("--drag-x");
    el.style.removeProperty("--drag-y");
    el.style.removeProperty("--tilt");
    el.classList.remove("dragging");
  }

  function commit() {
    if (choice === null || busy || flying) return;
    setFlying(true);
    sfxWhoosh();
    window.setTimeout(() => onConfirm(choice), 280);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!ready || busy || flying || !event.isPrimary) return;
    drag.current = { id: event.pointerId, y: event.clientY, x: event.clientX, active: false };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state || state.id !== event.pointerId) return;
    const dx = event.clientX - state.x;
    const dy = event.clientY - state.y;
    if (!state.active && Math.hypot(dx, dy) < 8) return;
    if (!state.active) {
      state.active = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.classList.add("dragging");
    }
    event.currentTarget.style.setProperty("--drag-x", `${dx * 0.18}px`);
    event.currentTarget.style.setProperty("--drag-y", `${Math.min(18, dy)}px`);
    event.currentTarget.style.setProperty("--tilt", `${Math.max(-10, Math.min(10, dx * 0.04))}deg`);
    if (dy < -78) {
      resetDrag();
      commit();
    }
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id === event.pointerId) resetDrag();
  }

  return (
    <div className={`legislative ${incoming ? "incoming" : ""} ${flying ? "flying" : ""}`}>
      <p className="hint">
        {mode === "pass"
          ? ready
            ? "Swipe the two cards up to pass them, or tap Pass."
            : "Tap the policy you will discard."
          : ready
            ? "Swipe the chosen policy up to enact it, or tap Enact."
            : "Tap the policy you will enact."}
      </p>
      <div
        ref={surface}
        className="hand swipe-hand"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {cards.map((card, index) => {
          const selected = mode === "pass" ? choice !== null && choice !== index : choice === index;
          const discarded = mode === "pass" && choice === index;
          return (
            <button
              key={`${card}-${index}`}
              type="button"
              className={`policy ${card} ${selected ? "picked" : ""} ${discarded ? "toss" : ""}`}
              disabled={busy || flying}
              onClick={() => {
                sfxSelect();
                setChoice(index);
              }}
            >
              <span>{policyLabel(card)}</span>
              <small>{mode === "pass" ? (discarded ? "Discard" : selected ? "Pass" : "Choose") : selected ? "Enact" : "Choose"}</small>
            </button>
          );
        })}
      </div>
      <button type="button" className="primary" disabled={!ready || busy || flying} onClick={commit}>
        {mode === "pass" ? "Pass two cards" : "Enact policy"}
      </button>
      {veto && onVeto ? (
        <button type="button" className="danger" disabled={busy || flying} onClick={onVeto}>
          Propose Veto
        </button>
      ) : null}
    </div>
  );
}
