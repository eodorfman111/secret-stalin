import {it} from "node:test";
import assert from "node:assert/strict";
import {addHuman,addBot,createLobby} from "../src/lib/game/engine";
import {viewFor} from "../src/lib/game/view";
import {dispatch,type ActionBody} from "../src/lib/game/action";
import type {ClientView,Player} from "../src/lib/game/types";

function human(id:string):Player{
  return {id,name:id,alive:true,role:null,isBot:false,investigated:false,lastSeenAt:Date.now(),tokenHash:null};
}
export function move(v:ClientView):ActionBody{
  const other=v.players.find(p=>p.alive&&p.id!==v.you?.id&&(v.phase!=="power_investigate"||!p.investigated));
  switch(v.phase){
    case "nomination":return {type:"nominate",targetId:v.players.find(p=>p.eligiblePremier)?.id};
    case "voting":return {type:"vote",vote:"da"};
    case "legislative_chairman":return {type:"discard",index:0};
    case "legislative_premier":return {type:"enact",index:0};
    case "power_special":return {type:"special",targetId:other?.id};
    case "power_execution":return {type:"execute",targetId:other?.id};
    case "power_investigate":return {type:"investigate",targetId:other?.id};
    default:return {type:"ack"};
  }
}

for(let size=5;size<=10;size++)it("finishes solo, mixed and all-human games at "+size+" seats",()=>{
  for(let count of [1,3,size]){
    let state=createLobby("TEST",human("P0"));
    for(let i=1;i<count;i++)state=addHuman(state,human("P"+i));
    while(state.players.length<size)state=addBot(state,state.hostId);
    state=dispatch(state,state.players[0],{type:"start"});
    for(let n=0;n<250&&state.phase!=="game_over";n++){
      const board=viewFor(state,null,"board");
      assert.equal(board.secret,null);
      assert.equal(board.hand,null);
      assert.ok(board.players.every(p=>!p.revealedRole));
      const actor=state.players.find(p=>!p.isBot&&viewFor(state,p.id,"player").canAct);
      assert.ok(actor,state.phase);
      state=dispatch(state,actor,move(viewFor(state,actor.id,"player")));
    }
    assert.ok(state.winner);
  }
});
