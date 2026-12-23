const randomUUID = () => crypto.randomUUID();
import { BOT_NAMES, ROLE_COUNTS, freshDeck, partyOf, powersForCount } from "./rules";
import { cryptoRng, pick, shuffle, type Rng } from "./rng";
import { GameError, type GameState, type Player, type Policy, type RevealMode, type Role, type Vote } from "./types";

function clone(state: GameState): GameState {
  return structuredClone(state);
}

function now() {
  return Date.now();
}

function event(state: GameState, text: string) {
  state.events.push({ id: randomUUID(), text, at: now() });
  if (state.events.length > 80) state.events = state.events.slice(-80);
}

export function livingPlayers(state: GameState): Player[] {
  return state.players.filter((p) => p.alive);
}

export function playerById(state: GameState, id: string): Player {
  const player = state.players.find((p) => p.id === id);
  if (!player) throw new GameError("Player not found", 404);
  return player;
}

function nextLivingAfter(state: GameState, fromId: string): Player {
  const start = state.players.findIndex((p) => p.id === fromId);
  if (start < 0) throw new GameError("Seat not found");
  for (let step = 1; step <= state.players.length; step += 1) {
    const candidate = state.players[(start + step) % state.players.length]!;
    if (candidate.alive) return candidate;
  }
  throw new GameError("No living players remain");
}

export function termLimitsApplyToChairman(state: GameState): boolean {
  return livingPlayers(state).length > 5;
}

export function eligiblePremiers(state: GameState): Player[] {
  const chairmanId = state.chairmanId;
  return livingPlayers(state).filter((player) => {
    if (player.id === chairmanId) return false;
    if (player.id === state.lastElectedPremierId) return false;
    if (termLimitsApplyToChairman(state) && player.id === state.lastElectedChairmanId) return false;
    return true;
  });
}

function ensureDraw(state: GameState, needed: number, rng: Rng) {
  if (state.drawPile.length >= needed) return;
  state.drawPile = shuffle([...state.drawPile, ...state.discardPile], rng);
  state.discardPile = [];
}

function draw(state: GameState, count: number, rng: Rng): Policy[] {
  ensureDraw(state, count, rng);
  if (state.drawPile.length < count) throw new GameError("The policy deck is empty");
  return state.drawPile.splice(0, count);
}

function checkPolicyWin(state: GameState): boolean {
  if (state.reformerPolicies >= 5) {
    endGame(state, "reformer", "Five Reformer policies were enacted.");
    return true;
  }
  if (state.stalinistPolicies >= 6) {
    endGame(state, "stalinist", "Six Stalinist policies were enacted.");
    return true;
  }
  return false;
}

function endGame(state: GameState, winner: "reformer" | "stalinist", reason: string) {
  state.phase = "game_over";
  state.winner = winner;
  state.winReason = reason;
  state.chairmanHand = null;
  state.premierHand = null;
  state.peekCards = null;
  state.investigation = null;
  event(state, winner === "reformer" ? `Reformers win. ${reason}` : `Stalinists win. ${reason}`);
}

function enactPolicy(state: GameState, policy: Policy, source: "government" | "chaos", rng: Rng) {
  if (policy === "reformer") state.reformerPolicies += 1;
  else state.stalinistPolicies += 1;
  state.lastEnacted = policy;
  state.lastEnactmentSource = source;
  state.electionTracker = 0;
  if (state.stalinistPolicies >= 5) state.vetoUnlocked = true;
  event(
    state,
    source === "chaos"
      ? `Chaos: a ${policy === "reformer" ? "Reformer" : "Stalinist"} policy was enacted from the top of the deck.`
      : `A ${policy === "reformer" ? "Reformer" : "Stalinist"} policy was enacted.`,
  );
  if (checkPolicyWin(state)) return;
  if (source === "chaos" || policy === "reformer") {
    beginNextRound(state, rng);
    return;
  }
  const power = powersForCount(state.startingCount)[state.stalinistPolicies - 1] ?? null;
  if (!power) {
    beginNextRound(state, rng);
    return;
  }
  if (power === "investigate") state.phase = "power_investigate";
  if (power === "special") state.phase = "power_special";
  if (power === "peek") {
    state.peekCards = draw(state, 3, rng);
    state.phase = "power_peek";
  }
  if (power === "execution") state.phase = "power_execution";
  const president = state.chairmanId ? playerById(state, state.chairmanId).name : "The Chairman";
  const labels = {
    investigate: "Investigate Loyalty",
    special: "Call Special Election",
    peek: "Policy Peek",
    execution: "Execution",
  } as const;
  event(state, `${president} must use ${labels[power]}.`);
}

function beginNextRound(state: GameState, rng: Rng) {
  if (state.phase === "game_over") return;
  state.premierCandidateId = null;
  state.votes = {};
  state.chairmanHand = null;
  state.premierHand = null;
  state.peekCards = null;
  state.investigation = null;
  const living = livingPlayers(state);
  if (living.length === 0) return;
  if (state.specialReturnFromId) {
    const next = nextLivingAfter(state, state.specialReturnFromId);
    state.chairmanId = next.id;
    state.specialReturnFromId = null;
  } else if (state.chairmanId) {
    state.chairmanId = nextLivingAfter(state, state.chairmanId).id;
  } else {
    state.chairmanId = pick(living, rng).id;
  }
  state.phase = "nomination";
  const president = playerById(state, state.chairmanId);
  event(state, `${president.name} is the Chairman Candidate.`);
}

function triggerChaos(state: GameState, rng: Rng) {
  const [policy] = draw(state, 1, rng);
  state.lastElectedChairmanId = null;
  state.lastElectedPremierId = null;
  state.electionTracker = 0;
  event(state, "Three elections failed. The country is thrown into chaos.");
  enactPolicy(state, policy!, "chaos", rng);
}

function advanceTracker(state: GameState, rng: Rng) {
  state.electionTracker += 1;
  if (state.electionTracker >= 3) triggerChaos(state, rng);
  else beginNextRound(state, rng);
}

export function createLobby(code: string, host: Player): GameState {
  return {
    code,
    hostId: host.id,
    phase: "lobby",
    players: [host],
    spectators: [],
    startingCount: 0,
    revealMode: "screen",
    nightReady: {},
    nightStartedAt: null,
    reformerPolicies: 0,
    stalinistPolicies: 0,
    electionTracker: 0,
    drawPile: [],
    discardPile: [],
    chairmanId: null,
    premierCandidateId: null,
    lastElectedChairmanId: null,
    lastElectedPremierId: null,
    votes: {},
    lastVotes: null,
    lastVotePassed: null,
    chairmanHand: null,
    premierHand: null,
    peekCards: null,
    investigation: null,
    vetoUnlocked: false,
    specialReturnFromId: null,
    lastEnacted: null,
    lastEnactmentSource: null,
    winner: null,
    winReason: null,
    events: [{ id: randomUUID(), text: "The table is open.", at: now() }],
  };
}

export function addHuman(state: GameState, player: Player): GameState {
  const next = clone(state);
  if (next.phase !== "lobby") throw new GameError("This game has already started");
  if (next.players.length >= 10) throw new GameError("This room is full");
  if (next.players.some((p) => p.name.toLowerCase() === player.name.toLowerCase())) {
    throw new GameError("That name is already taken");
  }
  next.players.push(player);
  event(next, `${player.name} joined the table.`);
  return next;
}

export function addSpectator(state: GameState, spectator: GameState["spectators"][number]): GameState {
  const next = clone(state);
  next.spectators.push(spectator);
  return next;
}

export function addBot(state: GameState, actorId: string, rng: Rng = cryptoRng): GameState {
  const next = clone(state);
  if (next.hostId !== actorId) throw new GameError("Only the host can add a bot");
  if (next.phase !== "lobby") throw new GameError("Bots can only be added in the lobby");
  if (next.players.length >= 10) throw new GameError("This room is full");
  const used = new Set(next.players.map((p) => p.name.toLowerCase()));
  const name = BOT_NAMES.find((n) => !used.has(n.toLowerCase())) ?? `Bot ${next.players.length + 1}`;
  next.players.push({
    id: randomUUID(),
    name,
    isBot: true,
    alive: true,
    role: null,
    investigated: false,
    tokenHash: null,
    lastSeenAt: now(),
  });
  event(next, `${name} sat down as a bot.`);
  void rng;
  return next;
}

export function removeBot(state: GameState, actorId: string, botId: string): GameState {
  const next = clone(state);
  if (next.hostId !== actorId) throw new GameError("Only the host can remove a bot");
  if (next.phase !== "lobby") throw new GameError("Bots can only be removed in the lobby");
  const bot = next.players.find((p) => p.id === botId);
  if (!bot?.isBot) throw new GameError("That seat is not a bot");
  next.players = next.players.filter((p) => p.id !== botId);
  event(next, `${bot.name} left the table.`);
  return next;
}

function dealRoles(state: GameState, rng: Rng) {
  const count = state.players.length;
  const dist = ROLE_COUNTS[count];
  if (!dist) throw new GameError("Secret Stalin needs 5 to 10 players");
  const roles: Role[] = [
    ...Array(dist.reformers).fill("reformer"),
    ...Array(dist.stalinists).fill("stalinist"),
    "stalin",
  ] as Role[];
  const shuffled = shuffle(roles, rng);
  state.players.forEach((player, index) => {
    player.role = shuffled[index]!;
    player.alive = true;
    player.investigated = false;
  });
}

export function startGame(state: GameState, actorId: string, rng: Rng = cryptoRng): GameState {
  const next = clone(state);
  if (next.hostId !== actorId) throw new GameError("Only the host can start the game");
  if (next.phase !== "lobby" && next.phase !== "game_over") {
    throw new GameError("The game is already underway");
  }
  if (next.players.length < 5 || next.players.length > 10) {
    throw new GameError("Need 5 to 10 players to start");
  }
  next.startingCount = next.players.length;
  next.reformerPolicies = 0;
  next.stalinistPolicies = 0;
  next.electionTracker = 0;
  next.drawPile = shuffle(freshDeck(), rng);
  next.discardPile = [];
  next.chairmanId = null;
  next.premierCandidateId = null;
  next.lastElectedChairmanId = null;
  next.lastElectedPremierId = null;
  next.votes = {};
  next.lastVotes = null;
  next.lastVotePassed = null;
  next.chairmanHand = null;
  next.premierHand = null;
  next.peekCards = null;
  next.investigation = null;
  next.vetoUnlocked = false;
  next.specialReturnFromId = null;
  next.lastEnacted = null;
  next.lastEnactmentSource = null;
  next.winner = null;
  next.winReason = null;
  dealRoles(next, rng);
  next.revealMode = next.revealMode ?? "screen";
  next.nightReady = {};
  next.nightStartedAt = null;
  event(next, "Roles have been dealt. Hold to peek at your secret card.");
  if (next.revealMode === "screen") beginNextRound(next, rng);
  else {
    next.phase = "night";
    next.chairmanId = null;
    next.premierCandidateId = null;
    event(next, next.revealMode === "narrator" ? "Check your role, then the Virtual Narrator will run the night." : "Check your role, then run the night in person.");
  }
  return runBots(next, rng);
}

export function setRevealMode(state: GameState, actorId: string, mode: RevealMode): GameState {
  const next = clone(state);
  if (next.hostId !== actorId) throw new GameError("Only the host can change the reveal mode");
  if (next.phase !== "lobby") throw new GameError("Reveal mode can only change in the lobby");
  if (mode !== "narrator" && mode !== "in_person" && mode !== "screen") throw new GameError("Unknown reveal mode");
  next.revealMode = mode;
  return next;
}

function livingHumans(state: GameState) {
  return state.players.filter((p) => p.alive && !p.isBot);
}

export function ackNight(state: GameState, actorId: string): GameState {
  const next = clone(state);
  if (next.phase !== "night") throw new GameError("It is not night");
  const player = playerById(next, actorId);
  if (!player.alive) throw new GameError("You are out of the game");
  next.nightReady ??= {};
  next.nightReady[actorId] = true;
  return next;
}

export function startNarrator(state: GameState, actorId: string): GameState {
  const next = clone(state);
  if (next.phase !== "night") throw new GameError("It is not night");
  if (next.hostId !== actorId) throw new GameError("Only the host can start the narrator");
  if ((next.revealMode ?? "screen") !== "narrator") throw new GameError("This table is not using the Virtual Narrator");
  next.nightReady ??= {};
  if (livingHumans(next).some((p) => !next.nightReady[p.id])) throw new GameError("Wait until every player has checked their role");
  next.nightStartedAt = Date.now();
  event(next, "The Virtual Narrator is running the night.");
  return next;
}

export function finishNight(state: GameState, actorId: string, rng: Rng = cryptoRng): GameState {
  const next = clone(state);
  if (next.phase !== "night") throw new GameError("It is not night");
  if (next.hostId !== actorId) throw new GameError("Only the host can begin the first round");
  next.nightReady ??= {};
  if (livingHumans(next).some((p) => !next.nightReady[p.id])) throw new GameError("Wait until every player has checked their role");
  event(next, "The table is awake. Round 1 begins.");
  beginNextRound(next, rng);
  return next;
}

export function playAgain(state: GameState, actorId: string): GameState {
  const next = clone(state);
  if (next.hostId !== actorId) throw new GameError("Only the host can start another game");
  if (next.phase !== "game_over") throw new GameError("The current game is not over");
  next.phase = "lobby";
  next.startingCount = 0;
  next.nightReady = {};
  next.nightStartedAt = null;
  next.revealMode = next.revealMode ?? "screen";
  next.reformerPolicies = 0;
  next.stalinistPolicies = 0;
  next.electionTracker = 0;
  next.drawPile = [];
  next.discardPile = [];
  next.chairmanId = null;
  next.premierCandidateId = null;
  next.lastElectedChairmanId = null;
  next.lastElectedPremierId = null;
  next.votes = {};
  next.lastVotes = null;
  next.lastVotePassed = null;
  next.chairmanHand = null;
  next.premierHand = null;
  next.peekCards = null;
  next.investigation = null;
  next.vetoUnlocked = false;
  next.specialReturnFromId = null;
  next.lastEnacted = null;
  next.lastEnactmentSource = null;
  next.winner = null;
  next.winReason = null;
  for (const player of next.players) {
    player.role = null;
    player.alive = true;
    player.investigated = false;
  }
  event(next, "The table is ready for another game.");
  return next;
}

function requireChairman(state: GameState, actorId: string) {
  if (state.chairmanId !== actorId) throw new GameError("Only the Chairman can do that");
  const president = playerById(state, actorId);
  if (!president.alive) throw new GameError("You are out of the game");
}

export function nominate(state: GameState, actorId: string, targetId: string, rng: Rng = cryptoRng): GameState {
  const next = clone(state);
  if (next.phase !== "nomination") throw new GameError("It is not time to nominate");
  requireChairman(next, actorId);
  const eligible = eligiblePremiers(next);
  if (!eligible.some((p) => p.id === targetId)) throw new GameError("That player is not an eligible Premier");
  next.premierCandidateId = targetId;
  next.votes = {};
  next.phase = "voting";
  const president = playerById(next, actorId);
  const chancellor = playerById(next, targetId);
  event(next, `${president.name} nominated ${chancellor.name} for Premier.`);
  return next;
}

function finishVote(state: GameState, rng: Rng) {
  const living = livingPlayers(state);
  const revealed: Record<string, Vote> = {};
  let da = 0;
  for (const player of living) {
    const vote = state.votes[player.id];
    if (!vote) throw new GameError("Votes are incomplete");
    revealed[player.id] = vote;
    if (vote === "da") da += 1;
  }
  state.lastVotes = revealed;
  const passed = da * 2 > living.length;
  state.lastVotePassed = passed;
  const tally = living.map((p) => `${p.name}: ${revealed[p.id] === "da" ? "Da" : "Nyet"}`).join(", ");
  event(state, `Votes revealed — ${tally}.`);
  if (!passed) {
    event(state, "The government failed.");
    state.votes = {};
    advanceTracker(state, rng);
    return;
  }
  const president = playerById(state, state.chairmanId!);
  const chancellor = playerById(state, state.premierCandidateId!);
  state.lastElectedChairmanId = president.id;
  state.lastElectedPremierId = chancellor.id;
  event(state, `${president.name} and ${chancellor.name} were elected.`);
  if (state.stalinistPolicies >= 3 && chancellor.role === "stalin") {
    endGame(state, "stalinist", "Stalin was elected Premier after three Stalinist policies.");
    return;
  }
  if (state.stalinistPolicies >= 3) {
    event(state, `${chancellor.name} is not Stalin.`);
  }
  state.chairmanHand = draw(state, 3, rng);
  state.phase = "legislative_chairman";
  event(state, "The Chairman is reviewing three policies in secret.");
}

export function castVote(state: GameState, actorId: string, vote: Vote, rng: Rng = cryptoRng): GameState {
  const next = clone(state);
  if (next.phase !== "voting") throw new GameError("It is not time to vote");
  const player = playerById(next, actorId);
  if (!player.alive) throw new GameError("You are out of the game");
  if (vote !== "da" && vote !== "nyet") throw new GameError("Vote Da or Nyet");
  next.votes[actorId] = vote;
  const living = livingPlayers(next);
  if (living.every((p) => next.votes[p.id])) finishVote(next, rng);
  return next;
}

export function chairmanDiscard(state: GameState, actorId: string, index: number, rng: Rng = cryptoRng): GameState {
  const next = clone(state);
  if (next.phase !== "legislative_chairman") throw new GameError("The Chairman is not discarding");
  requireChairman(next, actorId);
  const hand = next.chairmanHand;
  if (!hand || index < 0 || index >= hand.length) throw new GameError("Choose a policy to discard");
  const discarded = hand[index]!;
  const remaining = hand.filter((_, i) => i !== index);
  next.discardPile.push(discarded);
  next.chairmanHand = null;
  next.premierHand = remaining;
  next.phase = "legislative_premier";
  event(next, "The Chairman passed two policies to the Premier.");
  return next;
}

export function premierEnact(state: GameState, actorId: string, index: number, rng: Rng = cryptoRng): GameState {
  const next = clone(state);
  if (next.phase !== "legislative_premier") throw new GameError("The Premier is not enacting");
  if (next.premierCandidateId !== actorId) throw new GameError("Only the Premier can enact");
  const hand = next.premierHand;
  if (!hand || index < 0 || index >= hand.length) throw new GameError("Choose a policy to enact");
  const enacted = hand[index]!;
  const discarded = hand.find((_, i) => i !== index)!;
  next.discardPile.push(discarded);
  next.premierHand = null;
  enactPolicy(next, enacted, "government", rng);
  return next;
}

export function proposeVeto(state: GameState, actorId: string, rng: Rng = cryptoRng): GameState {
  const next = clone(state);
  if (next.phase !== "legislative_premier") throw new GameError("A veto can only be proposed now");
  if (!next.vetoUnlocked) throw new GameError("Veto power is not unlocked");
  if (next.premierCandidateId !== actorId) throw new GameError("Only the Premier can propose a veto");
  next.phase = "veto_chairman";
  event(next, "The Premier proposed a veto.");
  return next;
}

export function respondVeto(state: GameState, actorId: string, accept: boolean, rng: Rng = cryptoRng): GameState {
  const next = clone(state);
  if (next.phase !== "veto_chairman") throw new GameError("No veto is waiting");
  requireChairman(next, actorId);
  if (!accept) {
    next.phase = "legislative_premier";
    event(next, "The Chairman refused the veto. The Premier must enact a policy.");
    return next;
  }
  const hand = next.premierHand ?? [];
  next.discardPile.push(...hand);
  next.premierHand = null;
  event(next, "The Chairman agreed to the veto. Both policies were discarded.");
  advanceTracker(next, rng);
  return next;
}

export function investigate(state: GameState, actorId: string, targetId: string, rng: Rng = cryptoRng): GameState {
  const next = clone(state);
  if (next.phase !== "power_investigate") throw new GameError("Investigate Loyalty is not available");
  requireChairman(next, actorId);
  if (targetId === actorId) throw new GameError("You cannot investigate yourself");
  const target = playerById(next, targetId);
  if (!target.alive) throw new GameError("That player is out of the game");
  if (target.investigated) throw new GameError("That player has already been investigated");
  target.investigated = true;
  next.investigation = { targetId, party: partyOf(target.role!) };
  next.phase = "power_investigate_result";
  event(next, `${playerById(next, actorId).name} investigated ${target.name}'s party membership.`);
  return next;
}

export function ackPrivate(state: GameState, actorId: string, rng: Rng = cryptoRng): GameState {
  const next = clone(state);
  requireChairman(next, actorId);
  if (next.phase === "power_peek") {
    next.peekCards = null;
    event(next, "The Chairman finished the Policy Peek.");
    beginNextRound(next, rng);
    return next;
  }
  if (next.phase === "power_investigate_result") {
    next.investigation = null;
    beginNextRound(next, rng);
    return next;
  }
  throw new GameError("Nothing to confirm");
}

export function callSpecialElection(state: GameState, actorId: string, targetId: string, rng: Rng = cryptoRng): GameState {
  const next = clone(state);
  if (next.phase !== "power_special") throw new GameError("A special election is not available");
  requireChairman(next, actorId);
  if (targetId === actorId) throw new GameError("Choose another player");
  const target = playerById(next, targetId);
  if (!target.alive) throw new GameError("That player is out of the game");
  next.specialReturnFromId = actorId;
  next.chairmanId = target.id;
  next.premierCandidateId = null;
  next.phase = "nomination";
  event(next, `${playerById(next, actorId).name} called a special election. ${target.name} is the next Chairman.`);
  return next;
}

export function executePlayer(state: GameState, actorId: string, targetId: string, rng: Rng = cryptoRng): GameState {
  const next = clone(state);
  if (next.phase !== "power_execution") throw new GameError("Execution is not available");
  requireChairman(next, actorId);
  if (targetId === actorId) throw new GameError("You cannot execute yourself");
  const target = playerById(next, targetId);
  if (!target.alive) throw new GameError("That player is already out");
  target.alive = false;
  event(next, `${playerById(next, actorId).name} executed ${target.name}.`);
  if (target.role === "stalin") {
    endGame(next, "reformer", "Stalin was executed.");
    return next;
  }
  beginNextRound(next, rng);
  return next;
}

export function leaveSeat(state: GameState, actorId: string, rng: Rng = cryptoRng): GameState {
  const next = clone(state);
  const spectator = next.spectators.find((s) => s.id === actorId);
  if (spectator) {
    next.spectators = next.spectators.filter((s) => s.id !== actorId);
    return next;
  }
  const player = next.players.find((p) => p.id === actorId);
  if (!player) throw new GameError("You are not at this table", 404);
  if (next.phase === "lobby" || next.phase === "game_over") {
    next.players = next.players.filter((p) => p.id !== actorId);
    event(next, `${player.name} left the table.`);
    if (next.hostId === actorId) {
      const successor = next.players.find((p) => !p.isBot) ?? next.players[0];
      next.hostId = successor?.id ?? "";
    }
    return next;
  }
  player.tokenHash = null;
  player.isBot = true;
  player.lastSeenAt = now();
  event(next, `${player.name} left. A bot will finish their seat.`);
  if (next.hostId === actorId) {
    const successor = next.players.find((p) => !p.isBot && p.id !== actorId);
    if (successor) next.hostId = successor.id;
  }
  return next;
}

function choosePolicyIndex(hand: Policy[], role: Role, prefer: Policy): number {
  const preferred = hand.findIndex((card) => card === prefer);
  if (preferred >= 0) return preferred;
  void role;
  return 0;
}

function botAct(state: GameState, rng: Rng): GameState | null {
  if (state.phase === "lobby" || state.phase === "game_over") return null;
  if (state.phase === "night") {
    const waiting = state.players.find((p) => p.isBot && p.alive && !state.nightReady[p.id]);
    if (!waiting) return null;
    return ackNight(state, waiting.id);
  }
  if (state.phase === "voting") {
    const waiting = livingPlayers(state).find((p) => p.isBot && !state.votes[p.id]);
    if (!waiting) return null;
    const jaBias = waiting.role === "reformer" ? 0.62 : 0.7;
    const vote: Vote = rng() < jaBias ? "da" : "nyet";
    return castVote(state, waiting.id, vote, rng);
  }
  const president = state.chairmanId ? state.players.find((p) => p.id === state.chairmanId) : null;
  const chancellor = state.premierCandidateId
    ? state.players.find((p) => p.id === state.premierCandidateId)
    : null;
  if (state.phase === "nomination" && president?.isBot) {
    const eligible = eligiblePremiers(state);
    return nominate(state, president.id, pick(eligible, rng).id, rng);
  }
  if (state.phase === "legislative_chairman" && president?.isBot && state.chairmanHand) {
    const prefer: Policy = president.role === "reformer" || president.role === "stalin" ? "stalinist" : "reformer";
    const index = choosePolicyIndex(state.chairmanHand, president.role!, prefer);
    return chairmanDiscard(state, president.id, index, rng);
  }
  if (state.phase === "legislative_premier" && chancellor?.isBot && state.premierHand) {
    const prefer: Policy = chancellor.role === "stalinist" ? "stalinist" : "reformer";
    const reformerIndex = state.premierHand.findIndex((c) => c === "reformer");
    const stalinistIndex = state.premierHand.findIndex((c) => c === "stalinist");
    let index = 0;
    if (prefer === "reformer" && reformerIndex >= 0) index = reformerIndex;
    if (prefer === "stalinist" && stalinistIndex >= 0) index = stalinistIndex;
    return premierEnact(state, chancellor.id, index, rng);
  }
  if (state.phase === "veto_chairman" && president?.isBot) {
    return respondVeto(state, president.id, false, rng);
  }
  if (state.phase === "power_investigate" && president?.isBot) {
    const pool = livingPlayers(state).filter((p) => p.id !== president.id && !p.investigated);
    if (pool.length === 0) return null;
    return investigate(state, president.id, pick(pool, rng).id, rng);
  }
  if ((state.phase === "power_peek" || state.phase === "power_investigate_result") && president?.isBot) {
    return ackPrivate(state, president.id, rng);
  }
  if (state.phase === "power_special" && president?.isBot) {
    const targets = livingPlayers(state).filter((p) => p.id !== president.id);
    return callSpecialElection(state, president.id, pick(targets, rng).id, rng);
  }
  if (state.phase === "power_execution" && president?.isBot) {
    const targets = livingPlayers(state).filter((p) => p.id !== president.id);
    return executePlayer(state, president.id, pick(targets, rng).id, rng);
  }
  return null;
}

export function runBots(state: GameState, rng: Rng = cryptoRng): GameState {
  let current = state;
  for (let i = 0; i < 40; i += 1) {
    const stepped = botAct(current, rng);
    if (!stepped) return current;
    current = stepped;
  }
  return current;
}

export function touch(state: GameState, actorId: string): GameState {
  const next = clone(state);
  const player = next.players.find((p) => p.id === actorId);
  if (player) player.lastSeenAt = now();
  const spectator = next.spectators.find((s) => s.id === actorId);
  if (spectator) spectator.lastSeenAt = now();
  return next;
}

