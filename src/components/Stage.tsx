import {useEffect,useState} from "react";

// A slow minor-key ostinato. All voices are synthesized on the device.
let ctx:AudioContext|undefined;
let enabled=true;
function unlock(){
  if(!enabled||document.hidden)return;
  ctx??=new AudioContext();
  void ctx.resume().then(score).catch(()=>{});
}
export function paper(release:boolean){
  if(release){
    const w=window as Window & {webkit?:{messageHandlers?:{impact?:{postMessage:(n:number)=>void}}}};
    w.webkit?.messageHandlers?.impact?.postMessage(1);
  }
  unlock();
  if(!enabled||!ctx)return;
  const t=ctx.currentTime, duration=release?.13:.24;
  const b=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*duration),ctx.sampleRate);
  const samples=b.getChannelData(0);
  for(let i=0;i<samples.length;i++){
    const x=i/samples.length;
    samples[i]=(Math.random()*2-1)*Math.sin(Math.PI*x)*(.12+.06*Math.sin(33*x));
  }
  const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter();
  source.buffer=b;filter.type="bandpass";
  filter.frequency.setValueAtTime(release?4200:900,t);
  filter.frequency.exponentialRampToValueAtTime(release?900:3800,t+duration);
  source.connect(filter).connect(ctx.destination);source.start(t);
}
let pulse=0, next=0;
function note(midi:number,at:number,length:number,level:number,type:OscillatorType="sine"){
  if(!ctx||!enabled)return;
  const voice=ctx.createOscillator(),gain=ctx.createGain();
  voice.type=type;voice.frequency.value=440*Math.pow(2,(midi-69)/12);
  gain.gain.setValueAtTime(.00001,at);
  gain.gain.exponentialRampToValueAtTime(level,at+.026);
  gain.gain.exponentialRampToValueAtTime(.00001,at+length);
  voice.connect(gain).connect(ctx.destination);
  voice.start(at);voice.stop(at+length+.02);
}
function score(){
  if(!ctx||!enabled||ctx.state!=="running")return;
  if(next<ctx.currentTime)next=ctx.currentTime+.03;
  while(next<ctx.currentTime+.18){
    const bar=Math.floor(pulse/8)%8,beat=pulse%8;
    const bass=[38,38,34,33,38,41,31,33][bar];
    const phrase=[69,65,64,62,65,69,70,64,74,72,69,65,67,62,64,61];
    if(beat===0||beat===4)note(bass,next,2,.09,"triangle");
    if(beat%2===0)note(bass+12+(beat===2?7:0),next,.4,.035,"triangle");
    if(beat===1||beat===6)note(phrase[bar*2+(beat===6?1:0)],next,1.55,.038);
    pulse++;next+=.32;
  }
}
export function Sound({cue}:{cue?:string}){
  const [on,set]=useState(enabled);
  useEffect(()=>{
    enabled=localStorage.getItem("table.sound")!=="off";
    set(enabled);
    window.addEventListener("pointerdown",unlock,true);
    window.addEventListener("click",unlock,true);
    const timer=window.setInterval(score,90);
    function pause(){if(document.hidden)void ctx?.suspend();else if(enabled)void ctx?.resume()}
    document.addEventListener("visibilitychange",pause);
    return ()=>{window.removeEventListener("pointerdown",unlock,true);window.removeEventListener("click",unlock,true);clearInterval(timer);document.removeEventListener("visibilitychange",pause)};
  },[]);
  useEffect(()=>{
    if(!cue||!ctx)return;
    const t=ctx.currentTime;
    (cue==="game_over"?[50,57,62,65,69,74]:cue==="voting"?[50,57]:[62]).forEach((n,i)=>note(n,t+i*.105,.65,.052,"triangle"));
  },[cue]);
  return <button className="sound" aria-pressed={on} onClick={()=>{
    ctx??=new AudioContext(); enabled=!enabled;set(enabled);localStorage.setItem("table.sound",enabled?"on":"off");
    if(enabled){void ctx.resume();score()}else void ctx.suspend();
  }}><span aria-hidden="true">♫</span> {on?"Music on":"Music off"}</button>
}

export function Poster(){
  return <div className="poster"><svg viewBox="0 0 480 252" aria-hidden="true">
    <defs>
      <radialGradient id="sun"><stop stopColor="#ff8854"/><stop offset="1" stopColor="#d83928"/></radialGradient>
      <pattern id="hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(25)"><path d="M0 0V4" stroke="#11191b" opacity=".25"/></pattern>
      <g id="tower"><path d="M-25 0v-65h5v-8h7v-21h4l9-40 9 40h4v21h7v8h5V0Z"/><circle cy="-49" r="12" fill="#efc788"/><path d="M0-58v9l6 4" stroke="#131a1b" strokeWidth="3" fill="none"/><path d="M-9-28V-6M0-28V-6M9-28V-6" stroke="#d65533" strokeWidth="3"/></g>
    </defs>
    <circle cx="240" cy="151" r="142" fill="url(#sun)"/>
    <g className="rays">{Array.from({length:30},(_,i)=><path key={i} transform={"rotate("+i*12+" 240 151)"} d="M240 151L223-80H257Z" fill="#ffd78d" opacity=".13"/>)}</g>
    <g fill="#efc888" opacity=".38"><path className="beam" d="M34 202L343-25H469Z"/><path className="beam right" d="M446 202L89-25H12Z"/></g>
    {[0,1].map(i=><g key={i} fill="#0e1518" transform={i?"translate(480 0) scale(-1 1)":""}>
      <path d="M0 215v-75l27-18v49h19v-22h42v-14h44v-15h21v95Z"/>
      <use href="#tower" x="78" y="207"/><use href="#tower" transform="translate(135 200) scale(.65)"/>
      <path d="M16 152v18m18 10v15m70-37v14" stroke="#e7b06d" strokeWidth="4"/>
    </g>)}
    <path fill="#0e1518" d="M55 235l103-52-44-44 70 9-11-43 123-4-7 47 76-15-45 49 105 53Z"/>
    <path fill="#f7d9a2" d="M179 108l115-14-8 27-17 19-26 35-47-33Z"/>
    <path fill="#11191b" d="M172 102l127-11-8 21-37 13-14 26-4-29-46 10Zm14 28 37 1-21 6Zm98-14-33 13 22-2Zm-70 29 22-6 23 4-19 5Z"/>
    <path fill="#0e1518" d="M111 116l58-26 15-54 49 6 40-18 31 53 63 15-78 14-89 12Z"/>
    <path fill="#ca3927" d="M174 76l120-15 10 16-135 13Z"/>
    <path fill="#f2c27f" d="M187 44l41 5-42 7-10 20Z"/>
    <path d="M130 147l52 12 53 55Zm216-4-63 15-32 54Z" fill="#394448"/>
    <path fill="url(#hatch)" d="M0 0H480V250H0Z"/>
    <path fill="#101719" d="M0 204l121-7 119 14 114-18 126 12v47H0Z"/>
  </svg><h1><span>Secret</span> Stalin</h1></div>;
}
