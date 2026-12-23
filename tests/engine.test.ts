import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ackNight,
  ackPrivate,
  addBot,
  addHuman,
  callSpecialElection,
  castVote,
  premierEnact,
  createLobby,
  eligiblePremiers,
  executePlayer,
  finishNight,
  investigate,
  nominate,
  chairmanDiscard,
  proposeVeto,
  respondVeto,
  runBots,
  setRevealMode,
  startGame,
  startNarrator,
} from "../src/lib/game/engine";
import { ROLE_COUNTS, powersForCount } from "../src/lib/game/rules";
import { viewFor } from "../src/lib/game/view";
import type { GameState, Player, Role } from "../src/lib/game/types";

function rngFrom(seed: number) {
  let value = seed;
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296;
    return value / 4294967296;
  };
}

function human(id: string, name: string): Player {
  return {
    id,
    name,
    isBot: false,
    alive: true,
    role: null,
    investigated: false,
    tokenHash: "x",
    lastSeenAt: Date.now(),
  };
}

function lobby(count: number): GameState {
  let state = createLobby("TEST", human("p0", "P0"));
  for (let i = 1; i < count; i += 1) state = addHuman(state, human(`p${i}`, `P${i}`));
  return state;
}

function started(count: number, seed = 7): GameState {
  return startGame(lobby(count), "p0", rngFrom(seed));
}

function forceRoles(state: GameState, roles: Role[]) {
  state.players.forEach((player, index) => {
    player.role = roles[index]!;
  });
}

function elect(state: GameState, chancellorId: string, vote: "da" | "nyet" = "da") {
  const chairmanId = state.chairmanId!;
  let next = nominate(state, chairmanId, chancellorId, rngFrom(1));
  for (const player of next.players.filter((p) => p.alive)) {
    next = castVote(next, player.id, vote, rngFrom(1));
  }
  return next;
}

describe("setup", () => {
  it("deals official role counts", () => {
    for (const count of [5, 6, 7, 8, 9, 10]) {
      const state = started(count, count * 11);
      const reformers = state.players.filter((p) => p.role === "reformer").length;
      const stalinists = state.players.filter((p) => p.role === "stalinist").length;
      const stalins = state.players.filter((p) => p.role === "stalin").length;
      assert.equal(reformers, ROLE_COUNTS[count]!.reformers);
      assert.equal(stalinists, ROLE_COUNTS[count]!.stalinists);
      assert.equal(stalins, 1);
      assert.equal(state.drawPile.length, 17);
    }
  });

  it("uses the official stalinist boards", () => {
    assert.deepEqual(powersForCount(5), [null, null, "peek", "execution", "execution"]);
    assert.deepEqual(powersForCount(7), [null, "investigate", "special", "execution", "execution"]);
    assert.deepEqual(powersForCount(9), ["investigate", "investigate", "special", "execution", "execution"]);
  });
});

describe("privacy", () => {
  it("never sends another player's role or hidden cards", () => {
    const state = started(5, 3);
    const reformer = state.players.find((p) => p.role === "reformer")!;
    const view = viewFor(state, reformer.id, "player");
    assert.equal(view.secret?.role, "reformer");
    assert.equal(view.secret?.allies.length, 0);
    const raw = JSON.stringify(view);
    assert.equal(raw.includes("chairmanHand"), false);
    assert.equal(raw.includes("drawPile"), false);
    for (const player of view.players) assert.equal(player.revealedRole, null);

    const stalinist = state.players.find((p) => p.role === "stalinist")!;
    const stalin = state.players.find((p) => p.role === "stalin")!;
    const stalinistView = viewFor(state, stalinist.id, "player");
    assert.ok(stalinistView.secret?.allies.some((ally) => ally.id === stalin.id));
    const board = viewFor(state, state.spectators[0]?.id ?? null, "board");
    assert.equal(board.secret, null);
    assert.equal(board.hand, null);
  });

  it("hides Stalin's stalinist allies in 7+ player games", () => {
    const state = started(7, 9);
    const stalin = state.players.find((p) => p.role === "stalin")!;
    const stalinist = state.players.find((p) => p.role === "stalinist")!;
    assert.equal(viewFor(state, stalin.id, "player").secret?.allies.length, 0);
    assert.ok((viewFor(state, stalinist.id, "player").secret?.allies.length ?? 0) >= 2);
  });

  it("hides teammate names unless Reveal on Screen is enabled", () => {
    let state = setRevealMode(lobby(5), "p0", "narrator");
    state = startGame(state, "p0", rngFrom(3));
    assert.equal(state.phase, "night");
    const stalinist = state.players.find((p) => p.role === "stalinist")!;
    assert.equal(viewFor(state, stalinist.id, "player").secret?.allies.length, 0);
    assert.equal(viewFor(state, stalinist.id, "player").revealMode, "narrator");
  });
});

describe("night reveal", () => {
  it("lets the host run the narrator and then begin round 1", () => {
    let state = setRevealMode(lobby(5), "p0", "narrator");
    state = startGame(state, "p0", rngFrom(4));
    for (const player of state.players.filter((p) => !p.isBot)) state = ackNight(state, player.id);
    state = startNarrator(state, "p0");
    assert.ok(state.nightStartedAt);
    state = finishNight(state, "p0", rngFrom(4));
    assert.equal(state.phase, "nomination");
    assert.ok(state.chairmanId);
  });
});

describe("elections", () => {
  it("requires a strict majority and treats a tie as failure", () => {
    let state = started(5, 2);
    const chairmanId = state.chairmanId!;
    const chancellor = eligiblePremiers(state)[0]!;
    state = nominate(state, chairmanId, chancellor.id);
    const living = state.players.filter((p) => p.alive);
    state = castVote(state, living[0]!.id, "da");
    state = castVote(state, living[1]!.id, "da");
    state = castVote(state, living[2]!.id, "nyet");
    state = castVote(state, living[3]!.id, "nyet");
    assert.equal(state.phase, "voting");
    state = castVote(state, living[4]!.id, "nyet");
    assert.equal(state.lastVotePassed, false);
    assert.equal(state.electionTracker, 1);
    assert.equal(state.phase, "nomination");
  });

  it("applies term limits from the last elected government", () => {
    let state = started(6, 4);
    const firstChairman = state.chairmanId!;
    const chancellor = eligiblePremiers(state)[0]!;
    state = elect(state, chancellor.id, "da");
    assert.equal(state.phase, "legislative_chairman");
    state = chairmanDiscard(state, state.chairmanId!, 0);
    state = premierEnact(state, state.premierCandidateId!, 0);
    if (state.phase.startsWith("power")) {
      // finish any power so the next nomination is reachable
      if (state.phase === "power_peek") state = ackPrivate(state, state.chairmanId!);
    }
    if (state.phase !== "nomination") return;
    const eligible = eligiblePremiers(state).map((p) => p.id);
    assert.equal(eligible.includes(chancellor.id), false);
    assert.equal(eligible.includes(firstChairman), false);
  });

  it("lets the previous chairman be nominated when five or fewer players live", () => {
    let state = started(5, 5);
    const firstChairman = state.chairmanId!;
    const chancellor = eligiblePremiers(state)[0]!;
    state = elect(state, chancellor.id, "da");
    state.chairmanHand = ["reformer", "reformer", "reformer"];
    state.phase = "legislative_chairman";
    state = chairmanDiscard(state, state.chairmanId!, 0);
    state.premierHand = ["reformer", "reformer"];
    state.phase = "legislative_premier";
    state = premierEnact(state, state.premierCandidateId!, 0);
    assert.equal(state.phase, "nomination");
    const eligible = eligiblePremiers(state).map((p) => p.id);
    assert.equal(eligible.includes(firstChairman), true);
    assert.equal(eligible.includes(chancellor.id), false);
  });
});

describe("legislation and powers", () => {
  it("runs the private 3-2-1 policy flow", () => {
    let state = started(5, 8);
    const chancellor = eligiblePremiers(state)[0]!;
    state = elect(state, chancellor.id, "da");
    const presidentView = viewFor(state, state.chairmanId!, "player");
    const other = state.players.find((p) => p.id !== state.chairmanId)!;
    assert.equal(presidentView.hand?.length, 3);
    assert.equal(viewFor(state, other.id, "player").hand, null);
    state = chairmanDiscard(state, state.chairmanId!, 1);
    const chancellorView = viewFor(state, state.premierCandidateId!, "player");
    assert.equal(chancellorView.hand?.length, 2);
    assert.equal(viewFor(state, state.chairmanId!, "player").hand, null);
    state = premierEnact(state, state.premierCandidateId!, 0);
    assert.equal(state.reformerPolicies + state.stalinistPolicies, 1);
  });

  it("reshuffles when fewer than three cards remain", () => {
    let state = started(5, 1);
    state.drawPile = ["reformer"];
    state.discardPile = ["stalinist", "stalinist", "reformer", "stalinist"];
    const chancellor = eligiblePremiers(state)[0]!;
    state = elect(state, chancellor.id, "da");
    assert.equal(state.chairmanHand?.length, 3);
    assert.equal(state.drawPile.length, 2);
  });

  it("ends the game if Stalin is elected premier after three stalinist policies", () => {
    let state = started(5, 6);
    forceRoles(state, ["reformer", "reformer", "reformer", "stalinist", "stalin"]);
    state.stalinistPolicies = 3;
    state.chairmanId = "p0";
    state.phase = "nomination";
    state = elect(state, "p4", "da");
    assert.equal(state.phase, "game_over");
    assert.equal(state.winner, "stalinist");
  });

  it("lets reformers win when Stalin is executed", () => {
    let state = started(7, 12);
    forceRoles(state, ["reformer", "reformer", "reformer", "reformer", "stalinist", "stalinist", "stalin"]);
    state.phase = "power_execution";
    state.chairmanId = "p0";
    state = executePlayer(state, "p0", "p6");
    assert.equal(state.winner, "reformer");
  });

  it("returns the presidency after a special election", () => {
    let state = started(7, 13);
    const order = state.players.map((p) => p.id);
    state.chairmanId = order[0]!;
    state.phase = "power_special";
    state = callSpecialElection(state, order[0]!, order[3]!);
    assert.equal(state.chairmanId, order[3]);
    const chancellor = eligiblePremiers(state)[0]!;
    state = elect(state, chancellor.id, "nyet");
    assert.equal(state.chairmanId, order[1]);
  });

  it("advances the election tracker when a veto is accepted", () => {
    let state = started(5, 14);
    state.vetoUnlocked = true;
    state.stalinistPolicies = 5;
    const chancellor = eligiblePremiers(state)[0]!;
    state = elect(state, chancellor.id, "da");
    state = chairmanDiscard(state, state.chairmanId!, 0);
    state = proposeVeto(state, state.premierCandidateId!);
    const chairmanId = state.chairmanId!;
    state = respondVeto(state, chairmanId, true);
    assert.equal(state.electionTracker, 1);
    assert.equal(state.reformerPolicies + state.stalinistPolicies, 5);
  });

  it("investigates party membership without revealing Stalin", () => {
    let state = started(7, 15);
    forceRoles(state, ["reformer", "reformer", "reformer", "reformer", "stalinist", "stalinist", "stalin"]);
    state.phase = "power_investigate";
    state.chairmanId = "p0";
    state = investigate(state, "p0", "p6");
    assert.equal(state.investigation?.party, "stalinist");
    const view = viewFor(state, "p0", "player");
    assert.equal(view.investigation?.party, "stalinist");
    assert.equal(view.players.find((p) => p.id === "p6")?.revealedRole, null);
    assert.equal(view.secret?.role, "reformer");
  });
});

describe("chaos and bots", () => {
  it("enacts the top policy after three failed elections and resets term limits", () => {
    let state = started(5, 16);
    state.drawPile = ["stalinist", "reformer", "reformer", "stalinist"];
    state.lastElectedPremierId = state.players[1]!.id;
    state.lastElectedChairmanId = state.players[0]!.id;
    for (let i = 0; i < 3; i += 1) {
      const chancellor = eligiblePremiers(state)[0]!;
      state = elect(state, chancellor.id, "nyet");
    }
    assert.equal(state.stalinistPolicies, 1);
    assert.equal(state.electionTracker, 0);
    assert.equal(state.lastElectedPremierId, null);
    assert.equal(state.phase, "nomination");
  });

  it("lets bots finish a table", () => {
    let state = createLobby("BOTS", human("host", "Host"));
    for (let i = 0; i < 4; i += 1) state = addBot(state, "host", rngFrom(i + 2));
    state = startGame(state, "host", rngFrom(21));
    state = runBots(state, rngFrom(22));
    for (let step = 0; step < 80 && state.phase !== "game_over"; step += 1) {
      const host = state.players.find((p) => p.id === "host")!;
      if (state.phase === "nomination" && state.chairmanId === "host") {
        state = nominate(state, "host", eligiblePremiers(state)[0]!.id);
      } else if (state.phase === "voting" && host.alive && !state.votes.host) {
        state = castVote(state, "host", "da");
      } else if (state.phase === "legislative_chairman" && state.chairmanId === "host") {
        state = chairmanDiscard(state, "host", 0);
      } else if (state.phase === "legislative_premier" && state.premierCandidateId === "host") {
        state = premierEnact(state, "host", 0);
      } else if (state.phase === "veto_chairman" && state.chairmanId === "host") {
        state = respondVeto(state, "host", false);
      } else if (state.phase === "power_investigate" && state.chairmanId === "host") {
        const target = state.players.find((p) => p.id !== "host" && p.alive && !p.investigated)!;
        state = investigate(state, "host", target.id);
      } else if ((state.phase === "power_peek" || state.phase === "power_investigate_result") && state.chairmanId === "host") {
        state = ackPrivate(state, "host");
      } else if (state.phase === "power_special" && state.chairmanId === "host") {
        state = callSpecialElection(state, "host", state.players.find((p) => p.id !== "host" && p.alive)!.id);
      } else if (state.phase === "power_execution" && state.chairmanId === "host") {
        state = executePlayer(state, "host", state.players.find((p) => p.id !== "host" && p.alive)!.id);
      }
      state = runBots(state, rngFrom(30 + step));
    }
    assert.equal(state.phase, "game_over");
    assert.ok(state.winner === "reformer" || state.winner === "stalinist");
  });
});
