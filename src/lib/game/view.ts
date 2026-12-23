import { eligiblePremiers, termLimitsApplyToChairman } from "./engine";
import { partyOf, powersForCount } from "./rules";
import type { ClientView, GameState, Player, Role } from "./types";

const CONNECTED_MS = 25_000;

function connected(lastSeenAt: number, isBot: boolean) {
  return isBot || Date.now() - lastSeenAt < CONNECTED_MS;
}

function revealModeOf(state: GameState) {
  return state.revealMode ?? "screen";
}

function alliesFor(state: GameState, player: Player): { id: string; name: string; role: Role }[] {
  if (revealModeOf(state) !== "screen") return [];
  if (!player.role || player.role === "reformer") return [];
  const smallGame = state.startingCount <= 6;
  if (player.role === "stalin") {
    if (!smallGame) return [];
    return state.players
      .filter((p) => p.id !== player.id && p.role === "stalinist")
      .map((p) => ({ id: p.id, name: p.name, role: p.role! }));
  }
  return state.players
    .filter((p) => p.id !== player.id && (p.role === "stalinist" || p.role === "stalin"))
    .filter((p) => (smallGame ? p.role === "stalin" || p.role === "stalinist" : true))
    .map((p) => ({ id: p.id, name: p.name, role: p.role! }));
}

function promptFor(state: GameState, viewerId: string | null, kind: "player" | "board" | null): string {
  const president = state.players.find((p) => p.id === state.chairmanId);
  const chancellor = state.players.find((p) => p.id === state.premierCandidateId);
  if (state.phase === "lobby") return "Waiting in the lobby.";
  if (state.phase === "night") {
    if (revealModeOf(state) === "narrator") return "Check your role, then follow the Virtual Narrator.";
    return "Check your role, then run the night in person.";
  }
  if (state.phase === "game_over") return state.winReason ?? "The game is over.";
  if (kind === "board" || !viewerId) {
    if (state.phase === "nomination") return `${president?.name ?? "The Chairman"} is choosing a Premier.`;
    if (state.phase === "voting") return "The table is voting.";
    if (state.phase === "legislative_chairman") return "The Chairman is reviewing policies.";
    if (state.phase === "legislative_premier" || state.phase === "veto_chairman") {
      return "The Premier is considering the agenda.";
    }
    return "The Chairman is using a power.";
  }
  if (state.phase === "nomination") {
    return viewerId === state.chairmanId ? "Nominate an eligible Premier." : `${president?.name} is choosing a Premier.`;
  }
  if (state.phase === "voting") {
    const you = state.players.find((p) => p.id === viewerId);
    if (you?.alive && !state.votes[viewerId]) return "Vote Da or Nyet in secret.";
    return "Waiting for the rest of the table to vote.";
  }
  if (state.phase === "legislative_chairman") {
    return viewerId === state.chairmanId ? "Discard one policy. Pass the other two." : "The Chairman is reviewing policies.";
  }
  if (state.phase === "legislative_premier") {
    return viewerId === state.premierCandidateId
      ? "Enact one policy, or propose a veto if it is unlocked."
      : "The Premier is considering the agenda.";
  }
  if (state.phase === "veto_chairman") {
    return viewerId === state.chairmanId ? "The Premier proposed a veto." : "The Chairman is deciding on the veto.";
  }
  if (state.phase === "power_investigate") {
    return viewerId === state.chairmanId ? "Investigate a player's party membership." : `${president?.name} is investigating.`;
  }
  if (state.phase === "power_investigate_result") {
    return viewerId === state.chairmanId ? "You alone see this party membership." : `${president?.name} is finishing an investigation.`;
  }
  if (state.phase === "power_peek") {
    return viewerId === state.chairmanId ? "These are the top three policies, in order." : `${president?.name} is peeking at the deck.`;
  }
  if (state.phase === "power_special") {
    return viewerId === state.chairmanId ? "Choose the next Chairman Candidate." : `${president?.name} is calling a special election.`;
  }
  if (state.phase === "power_execution") {
    return viewerId === state.chairmanId ? "Execute one player." : `${president?.name} must execute a player.`;
  }
  void chancellor;
  return "The table is in session.";
}

function canAct(state: GameState, viewerId: string | null): boolean {
  if (!viewerId) return false;
  const you = state.players.find((p) => p.id === viewerId);
  if (!you?.alive && state.phase !== "lobby" && state.phase !== "game_over") return false;
  if (state.phase === "night") {
    const humansReady = state.players.filter((p) => p.alive && !p.isBot).every((p) => state.nightReady?.[p.id]);
    if (!state.nightReady?.[viewerId]) return true;
    return state.hostId === viewerId && humansReady;
  }
  if (state.phase === "nomination") return state.chairmanId === viewerId;
  if (state.phase === "voting") return Boolean(you?.alive && !state.votes[viewerId]);
  if (state.phase === "legislative_chairman") return state.chairmanId === viewerId;
  if (state.phase === "legislative_premier") return state.premierCandidateId === viewerId;
  if (state.phase === "veto_chairman") return state.chairmanId === viewerId;
  if (
    state.phase === "power_investigate" ||
    state.phase === "power_investigate_result" ||
    state.phase === "power_peek" ||
    state.phase === "power_special" ||
    state.phase === "power_execution"
  ) {
    return state.chairmanId === viewerId;
  }
  return false;
}

export function viewFor(state: GameState, viewerId: string | null, kind: "player" | "board" | null): ClientView {
  const viewer = viewerId ? state.players.find((p) => p.id === viewerId) ?? null : null;
  const spectator = viewerId ? state.spectators.find((s) => s.id === viewerId) ?? null : null;
  const eligible = state.phase === "nomination" ? new Set(eligiblePremiers(state).map((p) => p.id)) : new Set<string>();
  const votesRevealed = Boolean(state.lastVotes) && state.phase !== "voting";
  const gameOver = state.phase === "game_over";

  const players = state.players.map((player) => {
    const termLimited =
      player.id === state.lastElectedPremierId ||
      (termLimitsApplyToChairman(state) && player.id === state.lastElectedChairmanId);
    return {
      id: player.id,
      name: player.name,
      isBot: player.isBot,
      alive: player.alive,
      connected: connected(player.lastSeenAt, player.isBot),
      investigated: player.investigated,
      isHost: player.id === state.hostId,
      isChairman: player.id === state.chairmanId,
      isPremierCandidate: player.id === state.premierCandidateId,
      termLimited: Boolean(termLimited && player.alive && state.phase !== "lobby" && state.phase !== "game_over"),
      eligiblePremier: eligible.has(player.id),
      voted: state.phase === "voting" && Boolean(state.votes[player.id]),
      revealedRole: gameOver ? player.role : null,
    };
  });

  let secret: ClientView["secret"] = null;
  let hand: ClientView["hand"] = null;
  let peekCards: ClientView["peekCards"] = null;
  let investigation: ClientView["investigation"] = null;
  let yourVote: ClientView["yourVote"] = null;

  if (viewer && kind === "player" && viewer.role && state.phase !== "lobby") {
    secret = {
      role: viewer.role,
      party: partyOf(viewer.role),
      allies: alliesFor(state, viewer),
      stalinKnowsStalinists: state.startingCount <= 6,
    };
  }
  if (viewer && kind === "player" && state.phase === "legislative_chairman" && viewer.id === state.chairmanId) {
    hand = state.chairmanHand;
  }
  if (
    viewer &&
    kind === "player" &&
    (state.phase === "legislative_premier" || state.phase === "veto_chairman") &&
    viewer.id === state.premierCandidateId
  ) {
    hand = state.premierHand;
  }
  if (viewer && kind === "player" && state.phase === "power_peek" && viewer.id === state.chairmanId) {
    peekCards = state.peekCards;
  }
  if (viewer && kind === "player" && state.phase === "power_investigate_result" && viewer.id === state.chairmanId && state.investigation) {
    const target = state.players.find((p) => p.id === state.investigation!.targetId);
    investigation = {
      targetId: state.investigation.targetId,
      targetName: target?.name ?? "Unknown",
      party: state.investigation.party,
    };
  }
  if (viewer && state.phase === "voting") yourVote = state.votes[viewer.id] ?? null;

  return {
    code: state.code,
    phase: state.phase,
    you: viewer
      ? {
          id: viewer.id,
          name: viewer.name,
          kind: "player",
          alive: viewer.alive,
          isHost: viewer.id === state.hostId,
        }
      : spectator
        ? { id: spectator.id, name: "Table Board", kind: "board", alive: false, isHost: false }
        : null,
    players,
    startingCount: state.startingCount,
    revealMode: revealModeOf(state),
    nightReady: Boolean(viewerId && state.nightReady?.[viewerId]),
    nightReadyCount: state.players.filter((p) => p.alive && !p.isBot && state.nightReady?.[p.id]).length,
    nightNeeded: state.players.filter((p) => p.alive && !p.isBot).length,
    nightStartedAt: state.nightStartedAt ?? null,
    reformerPolicies: state.reformerPolicies,
    stalinistPolicies: state.stalinistPolicies,
    electionTracker: state.electionTracker,
    drawCount: state.drawPile.length,
    discardCount: state.discardPile.length,
    chairmanId: state.chairmanId,
    premierCandidateId: state.premierCandidateId,
    lastElectedChairmanId: state.lastElectedChairmanId,
    lastElectedPremierId: state.lastElectedPremierId,
    votesRevealed,
    revealedVotes: votesRevealed || gameOver ? state.lastVotes : null,
    lastVotePassed: state.lastVotePassed,
    yourVote,
    vetoUnlocked: state.vetoUnlocked,
    lastEnacted: state.lastEnacted,
    lastEnactmentSource: state.lastEnactmentSource,
    winner: state.winner,
    winReason: state.winReason,
    events: state.events.slice(-24),
    powers: powersForCount(state.startingCount || state.players.length || 5),
    secret,
    hand,
    peekCards,
    investigation,
    canAct: kind === "player" ? canAct(state, viewerId) : false,
    prompt: promptFor(state, viewerId, kind),
  };
}

export function publicLeakCheck(view: ClientView, state: GameState, viewerId: string | null) {
  const json = JSON.stringify(view);
  if (json.includes("tokenHash") || json.includes("drawPile") || json.includes("discardPile") || json.includes("chairmanHand")) {
    throw new Error("Secret field leaked into client view");
  }
  if (state.phase !== "game_over") {
    for (const player of state.players) {
      if (player.id === viewerId) continue;
      if (player.role && view.players.find((p) => p.id === player.id)?.revealedRole) {
        throw new Error("Another player's role leaked");
      }
    }
  }
}
