import {useEffect,useState} from "react";

// Table audio is synthesized on the device so the iOS bundle stays offline-safe.
// Every cue is faction-neutral: phones at the table must never leak Liberal/Fascist information.
const MUTE_KEY = "secretStalin.muted";

let ctx: AudioContext | undefined;
let master: GainNode | undefined;
let compressor: DynamicsCompressorNode | undefined;
let muted = false;
let musicOn = false;
let unlocked = false;
let pulse = 0, next = 0;
const listeners = new Set<() => void>();

type AudioContextCtor = typeof AudioContext;

function AudioContextClass(): AudioContextCtor | undefined {
  if (typeof window === "undefined") return undefined;
  return window.AudioContext || (window as Window & { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
}

function notify() {
  for (const listener of listeners) listener();
}

function readMuted() {
  try {
    return localStorage.getItem(MUTE_KEY) === "on";
  } catch {
    return false;
  }
}

function audio(): AudioContext | undefined {
  if (typeof window === "undefined") return undefined;
  const Ctor = AudioContextClass();
  if (!Ctor) return undefined;
  ctx ??= new Ctor();
  if (!master) {
    compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 18;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.18;
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.92;
    master.connect(compressor).connect(ctx.destination);
  }
  return ctx;
}

function silentUnlock(context: AudioContext) {
  const buffer = context.createBuffer(1, 1, context.sampleRate);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start(0);
}

export function unlockSpeech() {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  try {
    window.speechSynthesis.resume();
    const warm = new SpeechSynthesisUtterance(" ");
    warm.volume = 0;
    window.speechSynthesis.speak(warm);
  } catch {
    /* captions still work if speech is unavailable */
  }
}

export async function unlockAudio() {
  if (muted || document.hidden) return;
  const context = audio();
  if (!context) return;
  try {
    if (context.state !== "running") await context.resume();
    if (!unlocked) {
      silentUnlock(context);
      unlocked = true;
    }
    if (musicOn) score();
  } catch {
    /* iOS may still require a later tap */
  }
}

function dest() {
  audio();
  return master;
}

function noiseBuffer(duration: number) {
  const context = audio();
  if (!context) return undefined;
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
  return buffer;
}

function playNoise(duration: number, startHz: number, endHz: number, level: number, type: BiquadFilterType = "bandpass") {
  const context = audio();
  const output = dest();
  const buffer = noiseBuffer(duration);
  if (!context || !output || !buffer || muted || context.state !== "running") return;
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  const t = context.currentTime;
  source.buffer = buffer;
  filter.type = type;
  filter.frequency.setValueAtTime(startHz, t);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, endHz), t + duration);
  filter.Q.value = type === "bandpass" ? 0.9 : 0.7;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(level, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  source.connect(filter).connect(gain).connect(output);
  source.start(t);
}

function playTone(freq: number, duration: number, level: number, type: OscillatorType = "sine", delay = 0) {
  const context = audio();
  const output = dest();
  if (!context || !output || muted || context.state !== "running") return;
  const voice = context.createOscillator();
  const gain = context.createGain();
  const t = context.currentTime + delay;
  voice.type = type;
  voice.frequency.setValueAtTime(freq, t);
  voice.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.72), t + duration);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(level, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  voice.connect(gain).connect(output);
  voice.start(t);
  voice.stop(t + duration + 0.02);
}

function haptic(ms = 12) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* ignore unsupported haptics */
  }
}

function afterUnlock(play: () => void) {
  void unlockAudio().then(play);
}

export function sfxRiffle() {
  afterUnlock(() => {
    playNoise(0.09, 2800, 1400, 0.18);
    window.setTimeout(() => playNoise(0.08, 3200, 1600, 0.16), 55);
    window.setTimeout(() => playNoise(0.1, 2400, 1100, 0.18), 110);
  });
  haptic(10);
}

export function sfxWood() {
  afterUnlock(() => {
    playTone(148, 0.16, 0.22, "triangle");
    playTone(92, 0.22, 0.18, "sine", 0.01);
    playNoise(0.05, 900, 280, 0.14, "lowpass");
  });
  haptic(16);
}

export function sfxWhoosh() {
  afterUnlock(() => playNoise(0.22, 700, 2800, 0.16));
  haptic(8);
}

export function sfxDeal() {
  afterUnlock(() => {
    playNoise(0.12, 1800, 900, 0.16);
    window.setTimeout(() => playNoise(0.11, 2100, 1000, 0.15), 70);
  });
  haptic(10);
}

export function sfxSelect() {
  afterUnlock(() => playNoise(0.05, 2400, 1200, 0.14));
}

export function sfxVote() {
  afterUnlock(() => {
    playTone(210, 0.08, 0.16, "triangle");
    playNoise(0.06, 800, 300, 0.12, "lowpass");
  });
  haptic(8);
}

export function sfxEnact() {
  afterUnlock(() => {
    playNoise(0.08, 1200, 400, 0.18, "lowpass");
    playTone(120, 0.14, 0.16, "triangle");
  });
  haptic(14);
}

export function sfxPaper(release = true) {
  afterUnlock(() => playNoise(release ? 0.13 : 0.2, release ? 4200 : 900, release ? 900 : 3800, 0.15));
}

export function isMuted() {
  return muted;
}

export function setMuted(nextMuted: boolean) {
  muted = nextMuted;
  try {
    localStorage.setItem(MUTE_KEY, muted ? "on" : "off");
  } catch {
    /* ignore quota */
  }
  if (master) master.gain.value = muted ? 0 : 0.92;
  if (muted) void ctx?.suspend();
  else unlockAudio();
  notify();
}

export function useMuted() {
  const [value, setValue] = useState(muted);
  useEffect(() => {
    muted = readMuted();
    setValue(muted);
    const sync = () => setValue(muted);
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);
  return value;
}

function note(midi: number, at: number, length: number, level: number, type: OscillatorType = "sine") {
  const context = audio();
  const output = dest();
  if (!context || !output || muted || !musicOn || context.state !== "running") return;
  const voice = context.createOscillator(), gain = context.createGain();
  voice.type = type;
  voice.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
  gain.gain.setValueAtTime(0.00001, at);
  gain.gain.exponentialRampToValueAtTime(level, at + 0.026);
  gain.gain.exponentialRampToValueAtTime(0.00001, at + length);
  voice.connect(gain).connect(output);
  voice.start(at);
  voice.stop(at + length + 0.02);
}

function score() {
  const context = audio();
  if (!context || muted || !musicOn || context.state !== "running") return;
  if (next < context.currentTime) next = context.currentTime + 0.03;
  while (next < context.currentTime + 0.18) {
    const bar = Math.floor(pulse / 8) % 8, beat = pulse % 8;
    const bass = [38, 38, 34, 33, 38, 41, 31, 33][bar];
    const phrase = [69, 65, 64, 62, 65, 69, 70, 64, 74, 72, 69, 65, 67, 62, 64, 61];
    if (beat === 0 || beat === 4) note(bass, next, 2, 0.22, "triangle");
    if (beat % 2 === 0) note(bass + 12 + (beat === 2 ? 7 : 0), next, 0.4, 0.14, "triangle");
    if (beat === 1 || beat === 6) note(phrase[bar * 2 + (beat === 6 ? 1 : 0)], next, 1.55, 0.16);
    pulse++;
    next += 0.32;
  }
}

export function MuteButton({ compact = false }: { compact?: boolean }) {
  const silent = useMuted();
  return (
    <button
      type="button"
      className={`mute ${compact ? "compact" : ""}`}
      aria-pressed={silent}
      aria-label={silent ? "Unmute table sounds" : "Mute table sounds"}
      onClick={() => {
        unlockAudio();
        setMuted(!silent);
      }}
    >
      {silent ? "Muted" : "Mute"}
    </button>
  );
}

export function Sound({ cue }: { cue?: string }) {
  const [on, set] = useState(musicOn);
  useEffect(() => {
    muted = readMuted();
    if (master) master.gain.value = muted ? 0 : 0.92;
    const unlock = () => {
      void unlockAudio();
      unlockSpeech();
    };
    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("touchend", unlock, true);
    window.addEventListener("click", unlock, true);
    const timer = window.setInterval(score, 90);
    function pause() {
      if (document.hidden) void ctx?.suspend();
      else if (!muted) void unlockAudio();
    }
    document.addEventListener("visibilitychange", pause);
    return () => {
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("touchend", unlock, true);
      window.removeEventListener("click", unlock, true);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", pause);
    };
  }, []);
  useEffect(() => {
    if (!cue || muted) return;
    void unlockAudio().then(() => {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      (cue === "game_over" ? [50, 57, 62, 65, 69, 74] : cue === "voting" ? [50, 57] : [62]).forEach((n, i) =>
        note(n, t + i * 0.105, 0.65, 0.18, "triangle"),
      );
    });
  }, [cue]);
  return (
    <button
      className="sound"
      aria-pressed={on}
      onClick={() => {
        audio();
        musicOn = !musicOn;
        set(musicOn);
        if (musicOn) {
          setMuted(false);
          void unlockAudio().then(score);
        }
      }}
    >
      <span aria-hidden="true">♫</span> {on ? "Music on" : "Music off"}
    </button>
  );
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
