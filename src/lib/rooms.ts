import { sql, withTransaction, type QueryFn } from "./db";
import { hashToken, newId, newRoomCode, newToken, tokensMatch } from "./auth";
import {
  ackPrivate,
  addBot,
  addHuman,
  addSpectator,
  callSpecialElection,
  castVote,
  premierEnact,
  createLobby,
  executePlayer,
  investigate,
  leaveSeat,
  nominate,
  playAgain,
  chairmanDiscard,
  proposeVeto,
  removeBot,
  respondVeto,
  runBots,
  startGame,
  touch,
} from "./game/engine";
import { viewFor } from "./game/view";
import { GameError, type ClientView, type GameState, type Vote } from "./game/types";

type RoomRow = { code: string; state: GameState; version: number };

function asState(value: unknown): GameState {
  if (typeof value === "string") return JSON.parse(value) as GameState;
  return value as GameState;
}

async function loadRoom(query: QueryFn, code: string, lock: boolean): Promise<RoomRow> {
  const rows = await query<RoomRow>(
    lock
      ? "select code, state, version from rooms where code = $1 for update"
      : "select code, state, version from rooms where code = $1",
    [code],
  );
  const row = rows[0];
  if (!row) throw new GameError("Room not found", 404);
  return { code: row.code, state: asState(row.state), version: row.version };
}

async function saveRoom(query: QueryFn, code: string, state: GameState, version: number) {
  await query("update rooms set state = $2::jsonb, version = $3, updated_at = now() where code = $1", [
    code,
    JSON.stringify(state),
    version + 1,
  ]);
}

function findActor(state: GameState, token: string): { id: string; kind: "player" | "board" } {
  const player = state.players.find((p) => tokensMatch(token, p.tokenHash));
  if (player) return { id: player.id, kind: "player" };
  const spectator = state.spectators.find((s) => tokensMatch(token, s.tokenHash));
  if (spectator) return { id: spectator.id, kind: "board" };
  throw new GameError("Seat not found. Join again from the home screen.", 401);
}

export async function createRoom(name: string): Promise<{ code: string; token: string; view: ClientView }> {
  await sql("delete from rooms where updated_at < now() - interval '18 hours'");
  const token = newToken();
  const host = {
    id: newId(),
    name,
    isBot: false,
    alive: true,
    role: null,
    investigated: false,
    tokenHash: hashToken(token),
    lastSeenAt: Date.now(),
  };
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = newRoomCode();
    try {
      const state = createLobby(code, host);
      await sql("insert into rooms (code, state, version) values ($1, $2::jsonb, 1)", [code, JSON.stringify(state)]);
      return { code, token, view: viewFor(state, host.id, "player") };
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (!message.toLowerCase().includes("duplicate") && !message.toLowerCase().includes("unique")) throw error;
    }
  }
  throw new GameError("Could not allocate a room code", 500);
}

export async function joinRoom(
  code: string,
  name: string,
  board: boolean,
): Promise<{ token: string; view: ClientView }> {
  return withTransaction(async (query) => {
    const room = await loadRoom(query, code, true);
    const token = newToken();
    let state = room.state;
    let actorId: string;
    let kind: "player" | "board";
    if (board) {
      actorId = newId();
      kind = "board";
      state = addSpectator(state, { id: actorId, tokenHash: hashToken(token), lastSeenAt: Date.now() });
    } else {
      if (!name) throw new GameError("Enter a name");
      actorId = newId();
      kind = "player";
      state = addHuman(state, {
        id: actorId,
        name,
        isBot: false,
        alive: true,
        role: null,
        investigated: false,
        tokenHash: hashToken(token),
        lastSeenAt: Date.now(),
      });
    }
    await saveRoom(query, code, state, room.version);
    return { token, view: viewFor(state, actorId, kind) };
  });
}

export async function readView(code: string, token: string): Promise<ClientView> {
  return withTransaction(async (query) => {
    const room = await loadRoom(query, code, true);
    const actor = findActor(room.state, token);
    const state = touch(room.state, actor.id);
    await saveRoom(query, code, state, room.version);
    return viewFor(state, actor.id, actor.kind);
  });
}

export async function leaveRoom(code: string, token: string): Promise<void> {
  await withTransaction(async (query) => {
    const room = await loadRoom(query, code, true);
    const actor = findActor(room.state, token);
    let state = leaveSeat(room.state, actor.id);
    state = runBots(state);
    const humans = state.players.filter((p) => !p.isBot);
    if (humans.length === 0 && state.spectators.length === 0) {
      await query("delete from rooms where code = $1", [code]);
      return;
    }
    await saveRoom(query, code, state, room.version);
  });
}

type ActionBody = {
  type?: string;
  targetId?: string;
  index?: number;
  vote?: Vote;
  accept?: boolean;
  botId?: string;
};

export async function applyAction(code: string, token: string, body: ActionBody): Promise<ClientView> {
  return withTransaction(async (query) => {
    const room = await loadRoom(query, code, true);
    const actor = findActor(room.state, token);
    if (actor.kind !== "player") throw new GameError("The table board cannot act");
    let state = room.state;
    const type = body.type ?? "";
    if (type === "add_bot") state = addBot(state, actor.id);
    else if (type === "remove_bot") state = removeBot(state, actor.id, String(body.botId ?? ""));
    else if (type === "start") state = startGame(state, actor.id);
    else if (type === "play_again") state = playAgain(state, actor.id);
    else if (type === "nominate") state = nominate(state, actor.id, String(body.targetId ?? ""));
    else if (type === "vote") state = castVote(state, actor.id, body.vote as Vote);
    else if (type === "discard") state = chairmanDiscard(state, actor.id, Number(body.index));
    else if (type === "enact") state = premierEnact(state, actor.id, Number(body.index));
    else if (type === "propose_veto") state = proposeVeto(state, actor.id);
    else if (type === "respond_veto") state = respondVeto(state, actor.id, Boolean(body.accept));
    else if (type === "investigate") state = investigate(state, actor.id, String(body.targetId ?? ""));
    else if (type === "ack") state = ackPrivate(state, actor.id);
    else if (type === "special") state = callSpecialElection(state, actor.id, String(body.targetId ?? ""));
    else if (type === "execute") state = executePlayer(state, actor.id, String(body.targetId ?? ""));
    else throw new GameError("Unknown action");
    state = runBots(state);
    state = touch(state, actor.id);
    await saveRoom(query, code, state, room.version);
    return viewFor(state, actor.id, "player");
  });
}

export async function roomVersion(code: string): Promise<number> {
  const rows = await sql<{ version: number }>("select version from rooms where code = $1", [code]);
  if (!rows[0]) throw new GameError("Room not found", 404);
  return rows[0].version;
}
