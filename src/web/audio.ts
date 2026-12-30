// Ball, post and tackle are recordings (CC0, see audio-data.ts). The crowd, drum and whistle
// are still synthesised here.
import type { GameEvent } from '../game/sim';
import { RECORDED } from './audio-data';

type Hit = keyof typeof RECORDED;
const hits: Partial<Record<Hit, AudioBuffer>> = {};
let loading = false;
function load() {
  if (!ctx || loading) return;
  loading = true;
  // decoded from the bundle itself, so no request is made
  for (const name of Object.keys(RECORDED) as Hit[])
    ctx.decodeAudioData(Uint8Array.from(atob(RECORDED[name]), (c) => c.charCodeAt(0)).buffer, (b) => (hits[name] = b), () => {});
}
/** Play a recording, a little different each time. False until it is ready. */
function hit(name: Hit, vol: number, rate = 1) {
  const buffer = hits[name];
  if (!ctx || !buffer) return false;
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = buffer; src.playbackRate.value = rate * (0.94 + Math.random() * 0.12); g.gain.value = vol;
  src.connect(g).connect(master!); src.start();
  return true;
}

let ctx: AudioContext | null = null;
let muted = false;
let volume = 1, crowdOn = true, master: GainNode | null = null;
export function setVolume(v: number) {
  volume = v; muted = v === 0;
  if (master) master.gain.value = v;
  if (muted) ambience(false);
}
/** Where other sounds plug in, once a touch has allowed sound. */
export const output = () => (ctx && master && !muted ? { ctx, master } : null);
export function setCrowd(on: boolean) { crowdOn = on; if (!on) ambience(false); }

// The touchline: a low murmur of voices and a hand-drum pattern, all synthesised.
let murmur: { src: AudioBufferSourceNode; gain: GainNode } | null = null, beat = 0, nextBeat = 0;
export function ambience(on: boolean) {
  if (!ctx) return;
  if (!on || muted || !crowdOn) { murmur?.src.stop(); murmur = null; return; }
  if (!murmur) {
    const buf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (0.6 + 0.4 * Math.sin((i / d.length) * Math.PI * 14));
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), gain = ctx.createGain();
    src.buffer = buf; src.loop = true; f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 0.9; gain.gain.value = 0.07;
    src.connect(f).connect(gain).connect(master!); src.start();
    murmur = { src, gain }; nextBeat = ctx.currentTime + 0.1;
  }
  // schedule the drum a little ahead of time
  while (nextBeat < ctx.currentTime + 0.15) {
    const hit = [1, 0, 0.5, 0.5, 0, 0.7, 0.5, 0][beat++ % 8];
    if (hit) tone(beat % 8 === 1 ? 110 : 190, 70, 0.14, 'sine', 0.09 * hit, Math.max(0, nextBeat - ctx.currentTime));
    nextBeat += 0.19;
  }
}
export function unlockAudio() {
  try {
    ctx ??= new AudioContext(); void ctx.resume(); load();
    if (!master) { master = ctx.createGain(); master.gain.value = volume; master.connect(ctx.destination); }
  } catch { /* no sound on this device */ }
}

function tone(freq: number, to: number, dur: number, type: OscillatorType, vol: number, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master!); o.start(t); o.stop(t + dur);
}

/** A crowd "ooh" or groan: noise through a vowel that slides down. */
function sigh(dur: number, from: number, to: number, vol: number) {
  if (!ctx || !crowdOn) return;
  const t = ctx.currentTime, buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / d.length) ** 0.6;
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buf; f.type = 'bandpass'; f.Q.value = 3.5; g.gain.value = vol;
  f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
  src.connect(f).connect(g).connect(master!); src.start();
}

function crowd(dur: number, vol: number) {
  if (!ctx || !crowdOn) return;
  const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / d.length) * (0.7 + 0.3 * Math.sin(i / 1400));
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buf; f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.7; g.gain.value = vol;
  src.connect(f).connect(g).connect(master!); src.start();
}

/** The ball in the string: a short, soft rush of noise. */
function swish() {
  if (!ctx) return;
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.35), ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buf; f.type = 'highpass'; f.frequency.value = 1800; g.gain.value = 0.35;
  src.connect(f).connect(g).connect(master!); src.start();
}

/** `mine` says whether your side was the one attacking. */
export function play(e: GameEvent, mine = true) {
  if (muted) return;
  switch (e) {
    case 'kick': if (!hit(Math.random() < 0.5 ? 'kick' : 'kick2', 1)) tone(180, 60, 0.12, 'sine', 0.5); break;
    case 'pass': if (!hit('pass', 0.8)) tone(240, 110, 0.08, 'sine', 0.3); break;
    case 'tackle': if (!hit('tackle', 0.7)) tone(120, 50, 0.14, 'triangle', 0.4); break;
    case 'post': if (!hit('stone', 0.8, 0.75)) tone(620, 540, 0.22, 'triangle', 0.3); tone(410, 396, 0.3, 'sine', 0.12); sigh(1.1, 780, 380, 0.9); break; // a ring off the pipe
    case 'net': swish(); break;
    case 'miss': sigh(1.1, 720, 360, 0.8); break;
    case 'goal':
      if (!mine) { sigh(1.5, 420, 190, 1); crowd(0.8, 0.25); break; } // a groan, and the few who came with them
      crowd(2.4, 0.9); [523, 659, 784].forEach((f, i) => tone(f, f, 0.18, 'square', 0.08, i * 0.12)); break;
    case 'gutter': tone(300, 70, 0.4, 'sawtooth', 0.12); break;
    case 'whistle': tone(1900, 2100, 0.16, 'sine', 0.12); break;
    case 'dark': tone(440, 220, 0.8, 'triangle', 0.2); break;
    case 'over': crowd(2.2, 0.6); break;
    case 'foul': [0, 0.2].forEach((d) => tone(1700, 1900, 0.14, 'sine', 0.14, d)); break;
    case 'save': if (mine) sigh(0.9, 700, 420, 0.8); else crowd(0.9, 0.5); if (!hit('tackle', 0.6, 1.3)) tone(150, 60, 0.12, 'triangle', 0.4); break;
  }
}
