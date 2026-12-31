// The music: two highlife menu songs, an opening tune and a short call as each game starts,
// all written for this game and played by oscillators, so there is no recording to license.
import { output } from './audio';

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const BEAT = 60 / 112 / 4; // one sixteenth
// The theme: dance-band highlife over eight bars, C F C G then C F G C
const C = [48, 60, 64, 67, 72], F = [53, 60, 65, 69, 72], G = [55, 59, 62, 67, 71];
const CHORDS = [C, F, C, G, C, F, G, C];
const PLUCKS = [1, -1, 2, 3, -1, 4, -1, 2, 3, -1, 1, 2, -1, 3, 4, -1]; // lead guitar: which note of the chord, -1 for a rest
const BASS = new Map([[0, 0], [3, 0], [6, 7], [8, 12], [11, 7], [14, 4]]);
const BELL = new Set([0, 3, 6, 10, 12]);
/** The horns: [note, the third under it, which sixteenth, how many it lasts]. */
const HORNS: readonly (readonly [number, number, number, number])[] = [
  [76, 72, 0, 3], [79, 76, 3, 3], [76, 72, 6, 2], [72, 69, 10, 2], [74, 71, 12, 2], [76, 72, 14, 2],
  [77, 74, 16, 4], [76, 72, 22, 2], [74, 71, 24, 2], [72, 69, 26, 5],
  [76, 72, 32, 3], [79, 76, 35, 3], [81, 77, 38, 4], [79, 76, 42, 5],
  [74, 71, 48, 3], [71, 67, 51, 3], [74, 71, 54, 7],
  [79, 76, 64, 3], [76, 72, 67, 3], [79, 76, 70, 2], [81, 77, 74, 2], [79, 76, 76, 2], [76, 72, 78, 2],
  [81, 77, 80, 4], [79, 76, 86, 2], [77, 74, 88, 2], [76, 72, 90, 5],
  [74, 71, 96, 3], [76, 72, 99, 3], [77, 74, 102, 4], [74, 71, 106, 2], [71, 67, 108, 4],
  [72, 67, 112, 10],
];

/** The second song: slower going, palm-wine style, mostly guitar and bell. */
const PALM = [[45, 57, 60, 64], [50, 57, 62, 65], [43, 55, 59, 62], [48, 55, 60, 64], [45, 57, 60, 64], [53, 57, 60, 65], [55, 59, 62, 67], [48, 60, 64, 67]];
const PICK = [0 + 1, -1, 3, 2, -1, 3, 1, -1, 2, -1, 3, 1, -1, 2, 3, -1];
const SONG = [[72, 0], [71, 6], [69, 10], [65, 16], [69, 22], [67, 32], [71, 38], [74, 42], [72, 48], [76, 56], [72, 64], [69, 70], [72, 80], [69, 86], [65, 90], [67, 96], [71, 104], [72, 112], [67, 118]] as const;
const LENGTH = CHORDS.length * 16;

let bus: GainNode | null = null, timer = 0, next = 0, at = 0;

function voice(freq: number, when: number, dur: number, type: OscillatorType, vol: number, bend = 1, into: AudioNode = bus!) {
  const { ctx } = output()!, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, when);
  if (bend !== 1) o.frequency.exponentialRampToValueAtTime(freq * bend, when + dur);
  g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(vol, when + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, when + dur);
  o.connect(g).connect(into); o.start(when); o.stop(when + dur + 0.02);
}

function palm16(i: number, when: number) {
  const bar = Math.floor(i / 16), s = i % 16, chord = PALM[bar]!;
  const n = PICK[s]!;
  if (n >= 0) { voice(hz(chord[n]!), when, 0.3, 'triangle', 0.12); voice(hz(chord[n]! + 12), when, 0.12, 'sine', 0.03); }
  if (s === 0 || s === 6 || s === 10) voice(hz(chord[0]! - 12 + (s === 6 ? 7 : 0)), when, 0.34, 'sine', 0.19);
  if (BELL.has(s)) voice(s ? 940 : 1180, when, 0.09, 'square', 0.011, 0.995);
  if (s === 3 || s === 11 || s === 14) voice(290, when, 0.08, 'triangle', 0.07, 0.6);
  for (const [note, t] of SONG) if (t === i) voice(hz(note), when, 0.45, 'triangle', 0.09);
}

function play16(i: number, when: number) {
  if (i >= LENGTH) return palm16(i - LENGTH, when);
  const bar = Math.floor(i / 16), s = i % 16, chord = CHORDS[bar]!;
  const n = PLUCKS[s]!;
  if (n >= 0) { voice(hz(chord[n]!), when, 0.2, 'triangle', 0.1); voice(hz(chord[n]!) * 2.003, when, 0.08, 'sine', 0.03); }
  if (s % 4 === 2) voice(hz(chord[2]! + 12), when, 0.06, 'square', 0.014); // second guitar, muted, off the beat
  const low = BASS.get(s);
  if (low !== undefined) voice(hz(chord[0]! - 12 + low), when, 0.22, 'sine', 0.2);
  if (BELL.has(s)) voice(1180, when, 0.11, 'square', 0.012, 0.995);
  if (s % 4 === 0) voice(130, when, 0.14, 'sine', s % 8 ? 0.13 : 0.22, 0.45); // low drum
  if (s === 4 || s === 7 || s === 12 || s === 15) voice(s % 4 ? 260 : 310, when, 0.08, 'triangle', 0.075, 0.6); // hand drum
  for (const [high, under, t, steps] of HORNS) if (t === i) {
    voice(hz(high), when, steps * BEAT + 0.08, 'sawtooth', 0.026);
    voice(hz(under), when, steps * BEAT + 0.08, 'sawtooth', 0.018);
  }
}

// ---- the opening tune and the call that starts a game ----

/** [note, which sixteenth, how many it lasts]: a brass line over bell and drums. */
type Line = readonly (readonly [number, number, number])[];
const OPENING: Line = [[67, 0, 2], [72, 2, 2], [76, 4, 3], [74, 8, 2], [72, 10, 2], [74, 12, 4], [69, 16, 2], [72, 18, 2], [77, 20, 3], [76, 24, 2], [74, 26, 2], [72, 28, 4],
  [71, 32, 2], [74, 34, 2], [79, 36, 3], [77, 40, 2], [76, 42, 2], [74, 44, 3], [76, 48, 2], [74, 51, 2], [72, 54, 8]];
const CALL: Line = [[67, 0, 2], [72, 2, 2], [76, 4, 2], [72, 7, 2], [79, 10, 6]];
const UNDER = [48, 53, 55, 48];

let tune: GainNode | null = null, tuneEnds = 0;

/** Play the opening tune, or the short call as a game starts. */
export function intro(kind: 'open' | 'game') {
  const out = output();
  hush();
  if (!out) return;
  music(false);
  const line = kind === 'open' ? OPENING : CALL, long = kind === 'open' ? 64 : 16;
  tune = out.ctx.createGain(); tune.gain.value = kind === 'open' ? 0.6 : 0.45;
  tune.connect(out.master);
  const from = out.ctx.currentTime + 0.05;
  const note = (freq: number, step: number, dur: number, type: OscillatorType, vol: number, bend = 1) => voice(freq, from + step * BEAT, dur, type, vol, bend, tune!);
  for (const [n, step, steps] of line) { note(hz(n), step, steps * BEAT + 0.08, 'sawtooth', 0.05); note(hz(n - 12), step, steps * BEAT + 0.08, 'triangle', 0.08); }
  for (let step = 0; step < long; step++) {
    const s = step % 16, root = UNDER[Math.floor(step / 16) % 4]!;
    if (BELL.has(s)) note(1180, step, 0.1, 'square', 0.014, 0.995);
    if (s % 4 === 0) note(130, step, 0.16, 'sine', 0.22, 0.45);
    if (s === 6 || s === 7 || s === 14) note(s % 2 ? 260 : 310, step, 0.08, 'triangle', 0.08, 0.6);
    if (s === 0 || s === 6 || s === 10) note(hz(root - 12), step, 0.3, 'sine', 0.2);
  }
  tuneEnds = from + long * BEAT + 0.4;
}

/** Cut the opening tune or call short. */
export function hush() { tune?.disconnect(); tune = null; tuneEnds = 0; }

/** Start or stop the menu songs. Safe to call every frame. */
export function music(on: boolean) {
  const out = output();
  if (on && out && out.ctx.currentTime < tuneEnds) return; // the opening tune has the floor
  if (!on || !out) {
    if (bus) {
      bus.disconnect();
      bus = null; clearInterval(timer);
    }
    return;
  }
  if (bus) return;
  bus = out.ctx.createGain(); bus.gain.value = 0.55;
  const soft = out.ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 3600;
  bus.connect(soft).connect(out.master);
  next = out.ctx.currentTime + 0.08; at = 0;
  const fill = () => {
    if (!bus) return;
    const now = bus.context.currentTime;
    if (next < now - 0.1) next = now + 0.05; // the tab was asleep: carry on from here
    while (next < now + 0.3) { play16(at, next); next += BEAT; at = (at + 1) % (LENGTH * 2); }
  };
  fill(); timer = setInterval(fill, 90) as unknown as number;
}
