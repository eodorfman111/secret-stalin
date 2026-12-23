export type Role = "reformer" | "stalinist" | "stalin";
export type Party = "reformer" | "stalinist";
export type Policy = "reformer" | "stalinist";
export type Vote = "da" | "nyet";
export type Winner = "reformer" | "stalinist";
export type Power = "investigate" | "special" | "peek" | "execution";
export type RevealMode = "narrator" | "in_person" | "screen";

export type Phase =
  | "lobby"
  | "night"
  | "nomination"
  | "voting"
  | "legislative_chairman"
  | "legislative_premier"
  | "veto_chairman"
  | "power_investigate"
  | "power_investigate_result"
  | "power_peek"
  | "power_special"
  | "power_execution"
  | "game_over";

export type Player = {
  id: string;
  name: string;
  isBot: boolean;
  alive: boolean;
  role: Role | null;
  investigated: boolean;
  tokenHash: string | null;
  lastSeenAt: number;
};

export type Spectator = {
  id: string;
  tokenHash: string;
  lastSeenAt: number;
};

export type GameEvent = {
  id: string;
  text: string;
  at: number;
};

export type GameState = {
  code: string;
  hostId: string;
  phase: Phase;
  players: Player[];
  spectators: Spectator[];
  startingCount: number;
  revealMode: RevealMode;
  nightReady: Record<string, boolean>;
  nightStartedAt: number | null;
  reformerPolicies: number;
  stalinistPolicies: number;
  electionTracker: number;
  drawPile: Policy[];
  discardPile: Policy[];
  chairmanId: string | null;
  premierCandidateId: string | null;
  lastElectedChairmanId: string | null;
  lastElectedPremierId: string | null;
  votes: Record<string, Vote>;
  lastVotes: Record<string, Vote> | null;
  lastVotePassed: boolean | null;
  chairmanHand: Policy[] | null;
  premierHand: Policy[] | null;
  peekCards: Policy[] | null;
  investigation: { targetId: string; party: Party } | null;
  vetoUnlocked: boolean;
  specialReturnFromId: string | null;
  lastEnacted: Policy | null;
  lastEnactmentSource: "government" | "chaos" | null;
  winner: Winner | null;
  winReason: string | null;
  events: GameEvent[];
};

export type ClientPlayer = {
  id: string;
  name: string;
  isBot: boolean;
  alive: boolean;
  connected: boolean;
  investigated: boolean;
  isHost: boolean;
  isChairman: boolean;
  isPremierCandidate: boolean;
  termLimited: boolean;
  eligiblePremier: boolean;
  voted: boolean;
  revealedRole: Role | null;
};

export type ClientView = {
  code: string;
  phase: Phase;
  you: {
    id: string;
    name: string;
    kind: "player" | "board";
    alive: boolean;
    isHost: boolean;
  } | null;
  players: ClientPlayer[];
  startingCount: number;
  revealMode: RevealMode;
  nightReady: boolean;
  nightReadyCount: number;
  nightNeeded: number;
  nightStartedAt: number | null;
  reformerPolicies: number;
  stalinistPolicies: number;
  electionTracker: number;
  drawCount: number;
  discardCount: number;
  chairmanId: string | null;
  premierCandidateId: string | null;
  lastElectedChairmanId: string | null;
  lastElectedPremierId: string | null;
  votesRevealed: boolean;
  revealedVotes: Record<string, Vote> | null;
  lastVotePassed: boolean | null;
  yourVote: Vote | null;
  vetoUnlocked: boolean;
  lastEnacted: Policy | null;
  lastEnactmentSource: "government" | "chaos" | null;
  winner: Winner | null;
  winReason: string | null;
  events: GameEvent[];
  powers: (Power | null)[];
  secret: {
    role: Role;
    party: Party;
    allies: { id: string; name: string; role: Role }[];
    stalinKnowsStalinists: boolean;
  } | null;
  hand: Policy[] | null;
  peekCards: Policy[] | null;
  investigation: { targetId: string; targetName: string; party: Party } | null;
  canAct: boolean;
  prompt: string;
};

export class GameError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
