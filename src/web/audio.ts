// Every sound is synthesised here; there are no audio files.
import type { GameEvent } from '../game/sim';

let ctx: AudioContext | null = null;
let muted = false;
export const toggleMute = () => (muted = !muted);
export function unlockAudio() {
  try { ctx ??= new AudioContext(); void ctx.resume(); } catch { /* no sound on this device */ }
}

function tone(freq: number, to: number, dur: number, type: OscillatorType, vol: number, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur);
}

function crowd(dur: number, vol: number) {
  if (!ctx) return;
  const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / d.length) * (0.7 + 0.3 * Math.sin(i / 1400));
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buf; f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.7; g.gain.value = vol;
  src.connect(f).connect(g).connect(ctx.destination); src.start();
}

export function play(e: GameEvent) {
  if (muted) return;
  switch (e) {
    case 'kick': tone(180, 60, 0.12, 'sine', 0.5); break;
    case 'pass': tone(240, 110, 0.08, 'sine', 0.3); break;
    case 'tackle': tone(120, 50, 0.14, 'triangle', 0.4); break;
    case 'stone': tone(900, 500, 0.06, 'square', 0.12); break;
    case 'goal': crowd(1.6, 0.8); [523, 659, 784].forEach((f, i) => tone(f, f, 0.18, 'square', 0.08, i * 0.12)); break;
    case 'gutter': tone(300, 70, 0.4, 'sawtooth', 0.12); break;
    case 'car': [0, 0.35].forEach((d) => { tone(392, 392, 0.25, 'square', 0.1, d); tone(466, 466, 0.25, 'square', 0.1, d); }); break;
    case 'goat': [0, 0.07, 0.14, 0.21, 0.28].forEach((d) => tone(430, 390, 0.08, 'sawtooth', 0.09, d)); break;
    case 'whistle': tone(1900, 2100, 0.16, 'sine', 0.12); break;
    case 'dark': tone(440, 220, 0.8, 'triangle', 0.2); break;
    case 'over': crowd(2.2, 0.6); break;
  }
}
