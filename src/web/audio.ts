// Match sound. Ball, post, tackle and the crowd are recordings (CC0, see audio-data.ts and
// crowd-data.ts). The bell, the drums and the whistle are made here.
import type { GameEvent } from '../game/sim';

let ctx: AudioContext | null = null;
let muted = false;
let volume = 1, crowdOn = true, master: GainNode | null = null;
export function setVolume(v: number) {
  volume = v; muted = v === 0;
  if (master) master.gain.value = v;
  if (muted) ambience(false);
}
export function setCrowd(on: boolean) { crowdOn = on; if (!on) ambience(false); }
/** Where other sounds plug in, once a touch has allowed sound. */
export const output = () => (ctx && master && !muted ? { ctx, master } : null);

type Hit = keyof typeof import('./audio-data').RECORDED;
const hits: Partial<Record<Hit, AudioBuffer>> = {};
type Made = keyof typeof import('./crowd-data').CROWD;
const made: Partial<Record<Made, AudioBuffer>> = {};
let loading = false;

function load() {
  if (!ctx || loading) return;
  loading = true;
  const decode = (data: string, done: (b: AudioBuffer) => void) =>
    ctx!.decodeAudioData(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer, done, () => {});
  // the recordings are a fifth of the game, so they come after it: fetched at the first touch, while
  // the game can already be played (until they land a kick makes a plain knock)
  void Promise.all([import('./audio-data'), import('./crowd-data')]).then(([{ RECORDED }, { CROWD }]) => {
    for (const name of Object.keys(RECORDED) as Hit[]) decode(RECORDED[name], (b) => (hits[name] = b));
    for (const name of Object.keys(CROWD) as Made[]) decode(CROWD[name], (b) => (made[name] = b));
  }).catch(() => { loading = false; }); // tried again at the next touch
}

export function unlockAudio() {
  try {
    const phone = navigator as Navigator & { audioSession?: { type: string } };
    if (phone.audioSession) phone.audioSession.type = 'playback';
    ctx ??= new AudioContext(); void ctx.resume(); load();
    if (!master) { master = ctx.createGain(); master.gain.value = volume; master.connect(ctx.destination); }
  } catch { /* no sound on this device */ }
}

/** Play a ready sound through an optional low-pass, which puts it further away. */
function sample(buffer: AudioBuffer | undefined, vol: number, rate = 1, delay = 0, muffle = 0) {
  if (!ctx || !buffer) return false;
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = buffer; src.playbackRate.value = rate * (0.95 + Math.random() * 0.1); g.gain.value = vol;
  if (muffle) {
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = muffle;
    src.connect(f).connect(g);
  } else src.connect(g);
  g.connect(master!); src.start(ctx.currentTime + delay);
  return true;
}
const hit = (name: Hit, vol: number, rate = 1) => sample(hits[name], vol, rate);

function tone(freq: number, to: number, dur: number, type: OscillatorType, vol: number, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master!); o.start(t); o.stop(t + dur + 0.02);
}

/** A pea whistle: two close notes, with the pea rattling in them. */
function whistle(dur: number, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay, g = ctx.createGain(), trill = ctx.createOscillator(), depth = ctx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09, t + 0.015); g.gain.setValueAtTime(0.09, t + dur - 0.04); g.gain.linearRampToValueAtTime(0, t + dur);
  trill.frequency.value = 38; depth.gain.value = 110; trill.connect(depth);
  for (const freq of [2790, 3130]) {
    const o = ctx.createOscillator(); o.frequency.value = freq; depth.connect(o.frequency);
    o.connect(g); o.start(t); o.stop(t + dur);
  }
  g.connect(master!); trill.start(t); trill.stop(t + dur);
}

/** The ball in the string: a short, soft rush of noise. */
function swish() {
  if (!ctx) return;
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.35), ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buf; f.type = 'highpass'; f.frequency.value = 1800; g.gain.value = 0.3;
  src.connect(f).connect(g).connect(master!); src.start();
}

// ---- the touchline: chatter, and the boys with a bell and two drums ----
let murmur: AudioBufferSourceNode | null = null, beat = 0, nextBeat = 0, party = 0;
const BELL = [1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1]; // the twelve-beat bell pattern of Ghanaian drumming
const LOW = [1, 0, 0, 0, 0, 0, 0.7, 0, 0, 0.5, 0, 0];
const HAND = [0, 0, 0.6, 1, 0, 0, 0, 0, 0.6, 1, 0, 0.5];

/** Called every frame: keeps the murmur going and schedules the drums a little ahead. */
export function ambience(on: boolean) {
  if (!ctx) return;
  if (!on || muted || !crowdOn) { murmur?.stop(); murmur = null; return; }
  if (!murmur) {
    if (!made.chatter) return;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    // MP3 adds a little silence at each end: loop inside it
    src.buffer = made.chatter; src.loop = true; src.loopStart = 0.05; src.loopEnd = made.chatter.duration - 0.05;
    f.type = 'lowpass'; f.frequency.value = 3500; g.gain.value = 0.2;
    src.connect(f).connect(g).connect(master!); src.start();
    murmur = src; nextBeat = ctx.currentTime + 0.1;
  }
  const now = ctx.currentTime;
  if (nextBeat < now - 0.2) nextBeat = now + 0.05; // the tab was asleep
  const lift = now < party ? 2.6 : 1; // the drummers wake up after a goal
  while (nextBeat < now + 0.2) {
    const i = beat++ % 12, delay = Math.max(0, nextBeat - now);
    if (BELL[i]) { const f = i === 0 ? 640 : 860; tone(f, f * 0.995, 0.13, 'triangle', 0.022 * lift, delay); tone(f * 2.76, f * 2.75, 0.07, 'sine', 0.008 * lift, delay); }
    if (LOW[i]) tone(115, 62, 0.2, 'sine', 0.09 * LOW[i]! * lift, delay);
    if (HAND[i]) tone(245, 185, 0.09, 'triangle', 0.035 * HAND[i]! * lift, delay);
    nextBeat += now < party ? 0.125 : 0.15;
  }
}

/** The voices: `mine` is a roar, the other side's goal a groan. */
function voices(name: Made, vol: number, rate = 1, delay = 0, muffle = 3200) {
  if (crowdOn) sample(made[name], vol, rate, delay, muffle);
}

/** `mine` says whether your side was the one attacking. */
export function play(e: GameEvent, mine = true) {
  if (muted || !ctx) return;
  switch (e) {
    case 'kick': case 'volley': if (!hit(Math.random() < 0.5 ? 'kick' : 'kick2', 1)) tone(180, 60, 0.12, 'sine', 0.5); break;
    case 'pass': case 'chip': if (!hit('pass', 0.8)) tone(240, 110, 0.08, 'sine', 0.3); break;
    case 'head': if (!hit('pass', 0.6, 1.35)) tone(330, 180, 0.07, 'sine', 0.3); break;
    case 'tackle': if (!hit('tackle', 0.7)) tone(120, 50, 0.14, 'triangle', 0.4); break;
    case 'post': // a ring off the pipe
      hit('stone', 0.7, 0.75);
      tone(523, 519, 0.55, 'sine', 0.16); tone(1444, 1430, 0.34, 'sine', 0.07); tone(2825, 2800, 0.18, 'sine', 0.035);
      voices('ooh', 0.55, 1.05); break;
    case 'net': swish(); break;
    case 'miss': voices('ooh', 0.6); break;
    case 'goal':
      if (!mine) { voices('groan', 0.6); voices('cheer', 0.18, 1.1, 0.25, 1100); break; } // and the few who came with them, far off
      voices('cheer', 0.85); voices('cheer', 0.45, 0.82, 0.18, 1800);
      if (crowdOn) sample(made.claps, 0.5, 1, 0.5);
      party = ctx.currentTime + 4; break;
    case 'save': if (mine) voices('ooh', 0.55, 1.1); else if (crowdOn) sample(made.claps, 0.45); if (!hit('tackle', 0.6, 1.3)) tone(150, 60, 0.12, 'triangle', 0.4); break;
    case 'skill': voices('ooh', 0.28, 1.35); break;
    case 'gutter': tone(300, 70, 0.4, 'sawtooth', 0.08); voices('ooh', 0.35, 0.85); break;
    case 'whistle': whistle(0.3); break;
    case 'foul': whistle(0.14); whistle(0.24, 0.2); break;
    case 'dark': tone(440, 220, 0.8, 'triangle', 0.2); whistle(0.4); break;
    case 'over': whistle(0.25); whistle(0.25, 0.38); whistle(0.8, 0.76); voices('cheer', 0.55, 1, 1.2); if (crowdOn) sample(made.claps, 0.5, 1, 1.4); break;
  }
}
