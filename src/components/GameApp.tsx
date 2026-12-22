"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ClientView, Policy, Role, Vote } from "@/lib/game/types";

import { Poster, Sound, paper } from "./Stage";
import { LocalTable } from "./LocalTable";

const SESSION_KEY = "secretStalin.session";

type Session = {
  code: string;
  token: string;
  kind: "player" | "board";
};

function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Session;
    if (!parsed?.code || !parsed?.token) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveSession(session: Session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

function clearSession() {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem("secretHitler.session");
  
  const url = new URL(window.location.href);
  url.search = "";
  window.history.replaceState({}, "", url.pathname);
}

async function api<T>(path: string, init?: RequestInit & { token?: string }): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set("content-type", "application/json");
  if (init?.token) headers.set("x-player-token", init.token);
  const response = await fetch(path, { ...init, headers });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "Request failed");
  return data;
}

function roleLabel(role: Role) {
  if (role === "stalin") return "Stalin";
  if (role === "stalinist") return "Fascist";
  return "Liberal";
}

function policyLabel(policy: Policy) {
  return policy === "reformer" ? "Liberal" : "Fascist";
}

export function GameApp({offline=false}:{offline?:boolean}={}) {
  const [local,open]=useState(false);
  useEffect(()=>{
    const hide=()=>setPeek(false);
    document.addEventListener("visibilitychange",hide);
    window.addEventListener("blur",hide);
    return ()=>{document.removeEventListener("visibilitychange",hide);window.removeEventListener("blur",hide)};
  },[]);
  const [session, setSession] = useState<Session | null>(null);
  const [view, setView] = useState<ClientView | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [peek, setPeek] = useState(false);
  const [booted, setBooted] = useState(false);
  const sessionRef = useRef<Session | null>(null);

  const applyView = useCallback((next: ClientView) => {
    setView(next);
    setError("");
  }, []);

  const refresh = useCallback(async (current: Session) => {
    const next = await api<ClientView>(`/api/rooms/${current.code}/state`, { token: current.token });
    applyView(next);
  }, [applyView]);

  useEffect(() => {
    const existing = offline ? null : loadSession();
    if (!existing) {
      setBooted(true);
      return;
    }
    sessionRef.current = existing;
    setSession(existing);
    refresh(existing)
      .catch(() => {
        clearSession();
        sessionRef.current = null;
        setSession(null);
        setView(null);
      })
      .finally(() => setBooted(true));
  }, [refresh, offline]);

  useEffect(() => {
    sessionRef.current = session;
    if (!session) return;
    let stopped = false;
    let source: EventSource | null = null;
    let poll: number | null = null;

    const connect = () => {
      if (stopped) return;
      source = new EventSource(`/api/rooms/${session.code}/events?token=${encodeURIComponent(session.token)}`);
      source.addEventListener("state", (event) => {
        try {
          applyView(JSON.parse((event as MessageEvent).data) as ClientView);
        } catch {
          /* ignore malformed frames */
        }
      });
      source.onerror = () => {
        source?.close();
        if (!stopped) window.setTimeout(connect, 800);
      };
    };

    connect();
    poll = window.setInterval(() => {
      const current = sessionRef.current;
      if (!current) return;
      refresh(current).catch(() => undefined);
    }, 1600);

    return () => {
      stopped = true;
      source?.close();
      if (poll) window.clearInterval(poll);
    };
  }, [session, applyView, refresh]);

  const act = async (body: Record<string, unknown>) => {
    if (!session || busy) return;
    setBusy(true);
    try {
      const next = await api<ClientView>(`/api/rooms/${session.code}/action`, {
        method: "POST",
        token: session.token,
        body: JSON.stringify(body),
      });
      applyView(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(false);
    }
  };

  const enter = (next: Session) => {
    saveSession(next);
    sessionRef.current = next;
    setSession(next);
  };

  const create = async () => {
    setBusy(true);
    setError("");
    try {
      const room = await api<{ code: string; token: string; view: ClientView }>("/api/rooms", {
        method: "POST",
        body: JSON.stringify({ name }),
      });
      enter({ code: room.code, token: room.token, kind: "player" });
      applyView(room.view);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create a room");
    } finally {
      setBusy(false);
    }
  };

  const join = async (board: boolean) => {
    setBusy(true);
    setError("");
    try {
      const room = await api<{ code: string; token: string; view: ClientView }>(`/api/rooms/${code.toUpperCase()}/join`, {
        method: "POST",
        body: JSON.stringify({ name, board }),
      });
      enter({ code: room.code, token: room.token, kind: board ? "board" : "player" });
      applyView(room.view);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join");
    } finally {
      setBusy(false);
    }
  };

  const leave = async () => {
    const current = sessionRef.current;
    clearSession();
    sessionRef.current = null;
    setSession(null);
    setView(null);
    setPeek(false);
    if (current) {
      await fetch(`/api/rooms/${current.code}/leave`, {
        method: "POST",
        headers: { "x-player-token": current.token },
      }).catch(() => undefined);
    }
  };

  if(local)return <LocalTable onExit={()=>open(false)}/>;
  if (!booted) {
    return (
      <main className="shell">
        <p className="muted">Opening the congress…</p>
      </main>
    );
  }

  if (!session || !view) {
    return (
      <Home offline={offline} local={()=>open(true)}
        name={name}
        code={code}
        error={error}
        busy={busy}
        onName={setName}
        onCode={setCode}
        onCreate={create}
        onJoin={() => join(false)}
        onBoard={() => join(true)}
      />
    );
  }

  if (view.you?.kind === "board") {
    return <Board view={view} onLeave={leave} />;
  }

  return (
    <PlayerScreen
      view={view}
      error={error}
      busy={busy}
      peek={peek}
      setPeek={setPeek}
      onAct={act}
      onLeave={leave}
    />
  );
}

function Home(props: {
  offline:boolean; local:()=>void;
  name: string;
  code: string;
  error: string;
  busy: boolean;
  onName: (value: string) => void;
  onCode: (value: string) => void;
  onCreate: () => void;
  onJoin: () => void;
  onBoard: () => void;
}) {
  const [mode,setMode]=useState("menu");
  const join=mode==="Join room",board=mode==="Table board";
  return <main className="shell home">
    <Sound/><Poster/>
    <div className="tag">★　5–10 players　 /　 Social deduction　★</div>
    <div className="paper">
      {mode==="menu"?<>
        {props.offline?<><h2>Gather the table</h2><p>Pass one phone between friends or take on the bots alone.</p></>:
          <div className="row">{["Create room","Join room"].map(m=><button key={m} className={m==="Create room"?"primary":""} onClick={()=>setMode(m)}>{m}</button>)}</div>}
        <button className={props.offline?"primary":""} onClick={props.local}>Play on one device</button>
        {!props.offline&&<button className="ghost" onClick={()=>setMode("Table board")}>Table board</button>}
      </>:<form onSubmit={e=>{e.preventDefault();(board?props.onBoard:join?props.onJoin:props.onCreate)()}}>
        <h2>{mode}</h2>
        {!board&&<label>Your name<input required maxLength={18} value={props.name} placeholder="Name" onChange={e=>props.onName(e.target.value)}/></label>}
        {(join||board)&&<label>Room code<input required minLength={4} maxLength={6} placeholder="ABCDEF" value={props.code} onChange={e=>props.onCode(e.target.value.toUpperCase().replace(/[^A-Z]/g,""))}/></label>}
        {props.error&&<p className="error">{props.error}</p>}
        <button className="primary" disabled={props.busy||(!board&&!props.name.trim())||((board||join)&&![4,6].includes(props.code.length))}>{mode}</button>
        <button type="button" className="ghost" disabled={props.busy} onClick={()=>setMode("menu")}>Back</button>
      </form>}
      <details><summary>How to play</summary>
        <p>Check your role in private. Each round the Chairman nominates a Premier. Discuss, then vote. Da needs a majority.</p>
        <p>The Chairman draws three policies and discards one. The Premier enacts one of the remaining two. Three failed elections force the top policy into law.</p>
        <p><b>Liberals</b> win by passing five policies or executing Stalin.</p>
        <p><b>Fascists</b> win by passing six policies or electing Stalin as Premier once three red policies are in force.</p>
      </details>
    </div>
    <p className="fine">CC BY-NC-SA 4.0 · Noncommercial edition</p>
  </main>;
}

function Tracks({ view, large }: { view: ClientView; large?: boolean }) {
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
        <header>Fascist {view.vetoUnlocked ? "· Veto unlocked" : ""}</header>
        <div className="slots">
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} className={i < view.stalinistPolicies ? "filled" : ""}>
              {i === 5 ? "Win" : view.powers[i] ? powerShort(view.powers[i]!) : i + 1}
            </span>
          ))}
        </div>
      </div>
      <div className="tracker">
        <span>Election Tracker</span>
        <div className="pips">
          {[0, 1, 2].map((i) => (
            <i key={i} className={i < view.electionTracker ? "on" : ""} />
          ))}
        </div>
        <small>
          Draw {view.drawCount} · Discard {view.discardCount}
        </small>
      </div>
    </section>
  );
}

function powerShort(power: string) {
  if (power === "investigate") return "Inv";
  if (power === "special") return "Elec";
  if (power === "peek") return "Peek";
  if (power === "execution") return "Exec";
  return power;
}


function SeatList({ view, onPick, pickLabel }: { view: ClientView; onPick?: (id: string) => void; pickLabel?: string }) {
  return (
    <ul className="seats">
      {view.players.map((player) => (
        <li key={player.id} className={`${player.alive ? "" : "dead"} ${player.id === view.you?.id ? "you" : ""}`}>
          <div>
            <strong>{player.name}</strong>
            <small>
              {player.isHost ? "Host · " : ""}
              {player.isBot ? "Bot · " : ""}
              {player.isChairman ? "Chairman · " : ""}
              {player.isPremierCandidate ? "Premier · " : ""}
              {player.termLimited ? "Term-limited · " : ""}
              {player.investigated ? "Investigated · " : ""}
              {!player.alive ? "Executed · " : ""}
              {view.phase === "voting" ? (player.voted ? "Voted" : "Waiting") : player.connected ? "Here" : "Away"}
              {player.revealedRole ? ` · ${roleLabel(player.revealedRole)}` : ""}
            </small>
          </div>
          {onPick && player.eligiblePremier ? (
            <button onClick={() => onPick(player.id)}>{pickLabel ?? "Nominate"}</button>
          ) : null}
          {onPick && !player.eligiblePremier && view.canAct && view.phase !== "nomination" && player.alive && player.id !== view.you?.id && !(view.phase === "power_investigate" && player.investigated) ? (
            <button onClick={() => onPick(player.id)}>{pickLabel ?? "Choose"}</button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function Feed({ view }: { view: ClientView }) {
  const items = useMemo(() => view.events.slice().reverse(), [view.events]);
  return (
    <ol className="feed">
      {items.map((item) => (
        <li key={item.id}>{item.text}</li>
      ))}
    </ol>
  );
}

function VoteReveal({ view }: { view: ClientView }) {
  if (!view.revealedVotes) return null;
  return (
    <div className="votes" key={JSON.stringify(view.revealedVotes)}>
      <strong>{view.lastVotePassed ? "Government elected" : "Government failed"}</strong>
      <div>
        {view.players
          .filter((p) => view.revealedVotes?.[p.id])
          .map((p) => (
            <span key={p.id} className={view.revealedVotes?.[p.id] === "da" ? "da" : "nyet"}>
              {p.name}: {view.revealedVotes?.[p.id] === "da" ? "Da" : "Nyet"}
            </span>
          ))}
      </div>
    </div>
  );
}

export function RoleCard({ view, peek, setPeek }: { view: ClientView; peek: boolean; setPeek: (value: boolean) => void }) {
  const drag=useRef<{id:number;y:number;drawn:boolean}|null>(null);
  function seal(el:HTMLElement){
    drag.current=null;
    el.style.removeProperty("--lift");
    setPeek(false);
  }
  if (!view.secret) return null;
  const secret = view.secret;
  return (
    <section
      className={`rolecard ${peek ? "open" : ""}`}
      onPointerDown={e=>{
        if(!e.isPrimary||e.button!==0)return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current={id:e.pointerId,y:e.clientY,drawn:false};
        paper(false);
      }}
      onPointerMove={e=>{
        const d=drag.current;
        if(!d||d.id!==e.pointerId)return;
        const lift=Math.min(64,Math.max(0,d.y-e.clientY));
        e.currentTarget.style.setProperty("--lift", -lift+"px");
        if(lift>=44&&!d.drawn){d.drawn=true;paper(true);setPeek(true)}
        if(lift<22&&d.drawn){d.drawn=false;setPeek(false)}
      }}
      onLostPointerCapture={e=>{if(drag.current?.id===e.pointerId)seal(e.currentTarget)}}
      onPointerCancel={e=>seal(e.currentTarget)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {peek ? (
        <>
          <p className="eyebrow">Secret role</p>
          <h2>{roleLabel(secret.role)}</h2>
          <p>Party membership: {secret.party === "reformer" ? "Liberal" : "Fascist"}</p>
          {secret.allies.length > 0 ? (
            <ul>
              {secret.allies.map((ally) => (
                <li key={ally.id}>
                  {ally.name}: {roleLabel(ally.role)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">
              {secret.role === "reformer"
                ? "You know only your own loyalty."
                : "Stalin does not know the other Fascists."}
            </p>
          )}
        </>
      ) : (
        <>
          <p className="eyebrow">Pull up and hold</p>
          <h2>Classified</h2>
          <p>Release to hide.</p>
        </>
      )}
      <button
        type="button"
        className="ghost"
        onPointerDown={(e) => e.stopPropagation()}
        onPointerUp={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          if(!peek)paper(true);
          setPeek(!peek);
        }}
      >
        {peek ? "Hide" : "Tap to reveal"}
      </button>
    </section>
  );
}

function Hand({
  cards,
  action,
  onPick,
  veto,
  onVeto,
}: {
  cards: Policy[];
  action: string;
  onPick: (index: number) => void;
  veto?: boolean;
  onVeto?: () => void;
}) {
  return (
    <div className="hand" key={action}>
      {cards.map((card, index) => (
        <button key={`${card}-${index}`} className={`policy ${card}`} onClick={() => {paper(true);onPick(index)}}>
          <span>{policyLabel(card)}</span>
          <small>{action}</small>
        </button>
      ))}
      {veto && onVeto ? (
        <button className="danger" onClick={onVeto}>
          Propose Veto
        </button>
      ) : null}
    </div>
  );
}

export function PlayerScreen(props: {
  local?:boolean;
  view: ClientView;
  error: string;
  busy: boolean;
  peek: boolean;
  setPeek: (value: boolean) => void;
  onAct: (body: Record<string, unknown>) => void;
  onLeave: () => void;
}) {
  const { view } = props;
  const president = view.players.find((p) => p.id === view.chairmanId);
  const chancellor = view.players.find((p) => p.id === view.premierCandidateId);

  return (
    <main className="shell play">
      <Sound cue={view.phase}/>
      <header className="topbar">
        <div>
          <p className="eyebrow">{props.local?"On device":"Room"}</p>
          <strong className="code">{props.local?view.you?.name:view.code}</strong>
        </div>
        <button className="ghost" onClick={props.onLeave}>
          Leave Game
        </button>
      </header>

      {view.phase !== "lobby" ? <Tracks view={view} /> : null}

      {view.phase !== "lobby" && view.phase !== "game_over" ? (
        <RoleCard view={view} peek={props.peek} setPeek={props.setPeek} />
      ) : null}

      {view.phase!=="game_over" && <p className="prompt" key={view.phase} aria-live="polite">{view.prompt}</p>}
      {president ? (
        <p className="muted center">
          Chairman: {president.name}
          {chancellor ? ` · Premier: ${chancellor.name}` : ""}
        </p>
      ) : null}

      {view.phase === "lobby" ? (
        <section className="panel">
          <h2>Lobby · {view.players.length}/10</h2>
          <p>Need 5 to 10 players. The host can add bots for a smaller table.</p>
          <SeatList view={view} />
          {view.you?.isHost ? (
            <div className="row">
              <button disabled={props.busy || view.players.length >= 10} onClick={() => props.onAct({ type: "add_bot" })}>
                Add Bot
              </button>
              <button
                className="primary"
                disabled={props.busy || view.players.length < 5}
                onClick={() => props.onAct({ type: "start" })}
              >
                Start Game
              </button>
            </div>
          ) : (
            <p className="muted">Waiting for the host to start.</p>
          )}
          {view.you?.isHost
            ? view.players
                .filter((p) => p.isBot)
                .map((bot) => (
                  <button key={bot.id} className="ghost" onClick={() => props.onAct({ type: "remove_bot", botId: bot.id })}>
                    Remove {bot.name}
                  </button>
                ))
            : null}
        </section>
      ) : null}

      {view.phase === "voting" && view.you?.alive ? (
        <div className="row vote-row">
          <button className="da" disabled={props.busy || Boolean(view.yourVote)} onClick={() => props.onAct({ type: "vote", vote: "da" satisfies Vote })}>
            Da
          </button>
          <button className="nyet" disabled={props.busy || Boolean(view.yourVote)} onClick={() => props.onAct({ type: "vote", vote: "nyet" })}>
            Nyet
          </button>
        </div>
      ) : null}

      <VoteReveal view={view} />

      {view.hand && view.phase === "legislative_chairman" ? (
        <Hand cards={view.hand} action="Discard" onPick={(index) => props.onAct({ type: "discard", index })} />
      ) : null}
      {view.hand && view.phase === "legislative_premier" ? (
        <Hand
          cards={view.hand}
          action="Enact"
          onPick={(index) => props.onAct({ type: "enact", index })}
          veto={view.vetoUnlocked}
          onVeto={() => props.onAct({ type: "propose_veto" })}
        />
      ) : null}

      {view.phase === "veto_chairman" && view.canAct ? (
        <div className="row">
          <button className="danger" onClick={() => props.onAct({ type: "respond_veto", accept: true })}>
            Agree to Veto
          </button>
          <button onClick={() => props.onAct({ type: "respond_veto", accept: false })}>Refuse Veto</button>
        </div>
      ) : null}

      {view.peekCards ? (
        <div className="hand">
          {view.peekCards.map((card, index) => (
            <div key={`${card}-${index}`} className={`policy ${card}`}>
              <span>{policyLabel(card)}</span>
              <small>Top {index + 1}</small>
            </div>
          ))}
          <button className="primary" onClick={() => props.onAct({ type: "ack" })}>
            Return cards
          </button>
        </div>
      ) : null}

      {view.investigation ? (
        <div className="panel">
          <h2>{view.investigation.targetName}</h2>
          <p>Party membership: {view.investigation.party === "reformer" ? "Liberal" : "Fascist"}</p>
          <button className="primary" onClick={() => props.onAct({ type: "ack" })}>
            Continue
          </button>
        </div>
      ) : null}

      {view.phase === "game_over" ? (
        <section className={"panel victory "+view.winner}>
          <h2>{view.winner === "reformer" ? "Liberals win" : "Fascists win"}</h2>
          <p>{view.winReason}</p>
          {view.you?.isHost ? (
            <button className="primary" onClick={() => props.onAct({ type: "play_again" })}>
              Play Again
            </button>
          ) : (
            <p className="muted">Waiting for the host to deal again.</p>
          )}
        </section>
      ) : null}

      {view.phase === "nomination" && view.canAct ? (
        <SeatList view={view} onPick={(id) => props.onAct({ type: "nominate", targetId: id })} pickLabel="Nominate" />
      ) : view.phase !== "lobby" ? (
        <SeatList
          view={view}
          onPick={
            view.canAct && (view.phase === "power_investigate" || view.phase === "power_special" || view.phase === "power_execution")
              ? (id) =>
                  props.onAct({
                    type: view.phase === "power_investigate" ? "investigate" : view.phase === "power_special" ? "special" : "execute",
                    targetId: id,
                  })
              : undefined
          }
          pickLabel={view.phase === "power_execution" ? "Execute" : view.phase === "power_investigate" ? "Investigate" : "Choose"}
        />
      ) : null}

      {props.error ? <p className="error">{props.error}</p> : null}
      <Feed view={view} />
    </main>
  );
}

function Board({ view, onLeave }: { view: ClientView; onLeave: () => void }) {
  const president = view.players.find((p) => p.id === view.chairmanId);
  const chancellor = view.players.find((p) => p.id === view.premierCandidateId);
  return (
    <main className="shell board">
      <Sound cue={view.phase}/>
      <header className="topbar">
        <div>
          <p className="eyebrow">Table Board · Room</p>
          <strong className="code">{view.code}</strong>
        </div>
        <button className="ghost" onClick={onLeave}>
          Leave Game
        </button>
      </header>
      <h1>Secret Stalin</h1>
      <Tracks view={view} large />
      <p className="prompt" key={view.phase} aria-live="polite">{view.prompt}</p>
      <p className="center">
        Chairman: {president?.name ?? "—"} · Premier: {chancellor?.name ?? "—"}
      </p>
      <VoteReveal view={view} />
      <SeatList view={view} />
      <Feed view={view} />
    </main>
  );
}

