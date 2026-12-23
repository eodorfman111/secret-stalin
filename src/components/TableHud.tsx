import type { ClientView } from "@/lib/game/types";
import { MuteButton } from "./Stage";

function powerShort(power: string) {
  if (power === "investigate") return "Inv";
  if (power === "special") return "Elec";
  if (power === "peek") return "Peek";
  if (power === "execution") return "Exec";
  return power;
}

function phaseLabel(view: ClientView) {
  if (view.phase === "lobby") return "Lobby";
  if (view.phase === "night") return "Night";
  if (view.phase === "nomination") return "Nomination";
  if (view.phase === "voting") return "Vote";
  if (view.phase === "legislative_chairman") return "Draw policies";
  if (view.phase === "legislative_premier") return "Enact policy";
  if (view.phase === "veto_chairman") return "Veto";
  if (view.phase === "power_investigate" || view.phase === "power_investigate_result") return "Investigate";
  if (view.phase === "power_peek") return "Policy peek";
  if (view.phase === "power_special") return "Special election";
  if (view.phase === "power_execution") return "Execution";
  if (view.phase === "game_over") return "Game over";
  return view.phase;
}

export function Tracks({ view, large }: { view: ClientView; large?: boolean }) {
  return (
    <section className={`tracks ${large ? "large" : ""}`}>
      <div className="track reformer">
        <header>Liberal</header>
        <div className="slots">
          {Array.from({ length: 5 }, (_, i) => (
            <span key={i} className={i < view.reformerPolicies ? "filled" : ""}>
              {i === 4 ? "Win" : i + 1}
            </span>
          ))}
        </div>
      </div>
      <div className="track stalinist">
        <header>Fascist {view.vetoUnlocked ? "· Veto" : ""}</header>
        <div className="slots">
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} className={i < view.stalinistPolicies ? "filled" : ""}>
              {i === 5 ? "Win" : view.powers[i] ? powerShort(view.powers[i]!) : i + 1}
            </span>
          ))}
        </div>
      </div>
      <div className="tracker">
        <span>Election</span>
        <div className="pips">
          {[0, 1, 2].map((i) => (
            <i key={i} className={i < view.electionTracker ? "on" : ""} />
          ))}
        </div>
        <small>
          Deck {view.drawCount} · Discard {view.discardCount}
        </small>
      </div>
    </section>
  );
}

export function TableHud({
  view,
  local,
  onLeave,
}: {
  view: ClientView;
  local?: boolean;
  onLeave: () => void;
}) {
  const president = view.players.find((p) => p.id === view.chairmanId);
  const chancellor = view.players.find((p) => p.id === view.premierCandidateId);
  const actor =
    view.phase === "nomination" || view.phase.startsWith("power_") || view.phase === "legislative_chairman" || view.phase === "veto_chairman"
      ? president
      : view.phase === "legislative_premier"
        ? chancellor
        : null;

  return (
    <header className="hud">
      <div className="hud-bar">
        <div>
          <p className="eyebrow">{local ? "On device" : "Room"}</p>
          <strong className="code">{local ? view.you?.name : view.code}</strong>
        </div>
        <div className="hud-actions">
          <MuteButton compact />
          <button type="button" className="ghost" onClick={onLeave}>
            Leave
          </button>
        </div>
      </div>
      {view.phase !== "lobby" ? <Tracks view={view} /> : null}
      {view.phase !== "lobby" ? (
        <p className="hud-turn">
          <span>
            <b>{phaseLabel(view)}</b>
            {actor ? ` · ${actor.name}` : ""}
          </span>
          <span>
            {president ? `President ${president.name}` : "President —"}
            {chancellor ? ` · Chancellor ${chancellor.name}` : ""}
          </span>
        </p>
      ) : null}
    </header>
  );
}
