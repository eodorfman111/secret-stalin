import {useState, useEffect} from "react";
import {addHuman, createLobby, runBots, addBot} from "../lib/game/engine";
import {dispatch} from "../lib/game/action";
import {viewFor} from "../lib/game/view";
import type {Player,GameState,RevealMode} from "../lib/game/types";
import {PlayerScreen,RoleCard} from "./GameApp";
import {NightPhase} from "./NightPhase";
import {RevealSettings} from "./RevealSettings";
import {MuteButton,Poster,Sound} from "./Stage";

function human(name:string):Player {
  return {name,id:crypto.randomUUID(),alive:true,isBot:false,investigated:false,lastSeenAt:Date.now(),tokenHash:null,role:null};
}

export function LocalTable({onExit}:{onExit:()=>void}) {
  const [names,setNames]=useState("");
  const [size,setSize]=useState(5);
  const [revealMode,setRevealMode]=useState<RevealMode>("narrator");
  const [state,update]=useState<GameState|null>(null);
  const [error,err]=useState("");
  const [deal,setDeal]=useState(0);
  const [locked,lock]=useState(true);
  const [peek,show]=useState(false);
  const humans=state?.players.filter(p=>!p.isBot)??[];
  const shared=humans.length>1;
  const over=state?.phase==="game_over";
  const reading=!over && deal<humans.length;
  const night=Boolean(state && !over && !reading && state.phase==="night");
  const actor=state && (over ? humans[0] : reading ? humans[deal] : night ? state.players.find(p=>p.id===state.hostId) : humans.find(p=>viewFor(state,p.id,"player").canAct));
  useEffect(()=>{
    function cover(){show(false);if(shared) lock(true)}
    window.addEventListener("blur",cover);
    document.addEventListener("visibilitychange",cover);
    return ()=>{window.removeEventListener("blur",cover);document.removeEventListener("visibilitychange",cover)};
  },[shared]);
  function start(){
    try{
      const players=names.split(",").map(x=>x.trim()).filter(Boolean);
      if(!players.length)players.push("You");
      if(players.length>size||players.some(n=>n.length>18))throw Error("Use up to "+size+" names, each 18 characters or fewer.");
      let game=createLobby("LOCAL",human(players[0]));
      for(const n of players.slice(1))game=addHuman(game,human(n));
      while(game.players.length<size)game=addBot(game,game.hostId);
      game=dispatch(game,{id:game.hostId},{type:"set_reveal_mode",mode:revealMode});
      update(dispatch(game,{id:game.hostId},{type:"start"}));
      setDeal(0);lock(true);show(false);err("");
    }catch(e){err((e as Error).message)}
  }
  function leave(){if(!state||over||window.confirm("End this local game?"))onExit()}
  if(!state)return <main className="shell home">
    <Sound/><Poster/><div className="paper">
    <h2>One device</h2><p>Play solo or pass the phone. Bots fill empty seats.</p>
    <label>Names, separated by commas<input placeholder="You" value={names} onChange={e=>setNames(e.target.value)}/></label>
    <label>Seats · {size}<input type="range" min="5" max="10" value={size} onChange={e=>setSize(+e.target.value)}/></label>
    <RevealSettings mode={revealMode} onChange={setRevealMode}/>
    {error&&<p className="error">{error}</p>}
    <button className="primary" onClick={start}>Deal roles</button>
    <button className="ghost" onClick={leave}>Back</button></div></main>;
  if(!actor)return <main className="shell"><MuteButton/><button onClick={()=>update(runBots(state))}>Continue bot turns</button><button onClick={leave}>Leave</button></main>;
  const view=viewFor(state,actor.id,"player");
  // A shared device has no per-player network presence.
  for(const player of view.players)player.connected=true;
  function advance(){
    show(false);lock(true);err("");window.scrollTo(0,0);
  }
  if(!over && shared && locked && !night)return <main className="shell home" key={actor.id}>
    <Sound/><MuteButton/><Poster/><div className="paper"><p className="eyebrow">Pass the device to</p><h2>{actor.name}</h2>
    <p>Keep the screen hidden from everyone else.</p>
    <button className="primary" onClick={()=>lock(false)}>I’m {actor.name}</button>
    <button className="ghost" onClick={leave}>End game</button></div></main>;
  if(reading)return <main className="shell home"><Sound/><MuteButton/><Poster/>
    <RoleCard view={view} peek={peek} setPeek={show}/>
    <button className="primary" onClick={()=>{
      if(state.phase==="night"){
        try{update(dispatch(state,actor,{type:"ack_night"}))}catch(e){err((e as Error).message)}
      }
      setDeal(deal+1);advance();
    }}>Seal dossier</button></main>;
  if(night)return <main className="shell play"><Sound/><MuteButton/>
    <NightPhase view={view} busy={false} onAct={body=>{
      try{update(dispatch(state,{id:state.hostId},body));err("")}catch(e){err((e as Error).message)}
    }}/>
    {error&&<p className="error">{error}</p>}
    <button className="ghost" onClick={leave}>Leave</button></main>;
  return <PlayerScreen view={view} peek={peek} setPeek={show} busy={false} error={error} onLeave={leave} local
    onAct={body=>{
      if(body.type==="play_again"){update(null);advance();return}
      try{update(dispatch(state,actor,body));advance()}catch(e){err((e as Error).message)}
    }}/>;
}
