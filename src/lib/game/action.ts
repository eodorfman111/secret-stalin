import {
  ackNight,
  ackPrivate,
  addBot,
  callSpecialElection,
  castVote,
  premierEnact,
  executePlayer,
  finishNight,
  investigate,
  nominate,
  playAgain,
  chairmanDiscard,
  proposeVeto,
  removeBot,
  respondVeto,
  runBots,
  setRevealMode,
  startGame,
  startNarrator,
  touch,
} from "./engine";
import { GameError, type GameState, type RevealMode, type Vote } from "./types";

export type ActionBody = {
  type?: string;
  targetId?: string;
  index?: number;
  vote?: Vote;
  accept?: boolean;
  botId?: string;
  mode?: RevealMode;
};

export function dispatch(state: GameState, actor: {id:string}, body: ActionBody) {
    const type = body.type ?? "";
    if (type === "add_bot") state = addBot(state, actor.id);
    else if (type === "remove_bot") state = removeBot(state, actor.id, String(body.botId ?? ""));
    else if (type === "set_reveal_mode") state = setRevealMode(state, actor.id, body.mode as RevealMode);
    else if (type === "start") state = startGame(state, actor.id);
    else if (type === "ack_night") state = ackNight(state, actor.id);
    else if (type === "start_narrator") state = startNarrator(state, actor.id);
    else if (type === "finish_night") state = finishNight(state, actor.id);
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
    return state;
}
