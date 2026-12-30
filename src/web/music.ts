// The menu tune: a short highlife-style loop written for this game and played by oscillators,
// so there is no recording to license. Also the feet: one scuff per step, made for each ground.
import { output } from './audio';

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const BEAT = 60 / 112 / 4; // one sixteenth
// eight bars: C F G F, then C F G C
const CHORDS = [[48, 60, 64, 67], [53, 60, 65, 69], [55, 62, 67, 71], [53, 60, 65, 69], [48, 60, 64, 67], [53, 60, 65, 69], [55, 62, 65, 71], [48, 60, 64, 72]];
const PLUCKS = [1, -1, 2, 3, -1, 2, -1, 1, 3, -1, 2, -1, 1, 2, -1, 3]; // which note of the chord, -1 for a rest
const BASS = new Map([[0, 0], [3, 7], [6, 12], [8, 7], [11, 0], [14, 7]]);
const BELL = new Set([0, 3, 6, 10, 12]);
const TUNE = [ // a lead line over the second half, one entry per sixteenth that starts a note
  [64, 0], [67, 3], [69, 6], [67, 8], [64, 11], [65, 16], [69, 19], [72, 22], [69, 24], [67, 30], [67, 32], [71, 35], [74, 38], [71, 40], [72, 48], [67, 52], [64, 56],
] as const;

let bus: GainNode | null = null, timer = 0, next = 0, at = 0;

function voice(freq: number, when: number, dur: number, type: OscillatorType, vol: number, bend = 1) {
  const { ctx } = output()!, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, when);
  if (bend !== 1) o.frequency.exponentialRampToValueAtTime(freq * bend, when + dur);
  g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(vol, when + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, when + dur);
  o.connect(g).connect(bus!); o.start(when); o.stop(when + dur + 0.02);
}

function play16(i: number, when: number) {
  const bar = Math.floor(i / 16), s = i % 16, chord = CHORDS[bar]!;
  const n = PLUCKS[s]!;
  if (n >= 0) { voice(hz(chord[n]!), when, 0.22, 'triangle', 0.11); voice(hz(chord[n]!) * 2.003, when, 0.09, 'sine', 0.035); }
  const low = BASS.get(s);
  if (low !== undefined) voice(hz(chord[0]! - 12 + low), when, 0.24, 'sine', 0.2);
  if (BELL.has(s)) voice(1180, when, 0.11, 'square', 0.012, 0.995);
  if (s % 8 === 0) voice(130, when, 0.16, 'sine', 0.22, 0.45); // low drum
  if (s === 4 || s === 7 || s === 12 || s === 15) voice(s % 4 ? 260 : 310, when, 0.08, 'triangle', 0.075, 0.6); // hand drum
  if (bar >= 4) for (const [note, t] of TUNE) if (t === i - 64) voice(hz(note), when, 0.34, 'sawtooth', 0.03);
}

/** Start or stop the tune. Safe to call every frame. */
export function music(on: boolean) {
  const out = output();
  if (!on || !out) {
    if (bus) {
      const old = bus, t = old.context.currentTime;
      old.gain.setTargetAtTime(0, t, 0.08); setTimeout(() => old.disconnect(), 600);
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
    while (next < now + 0.3) { play16(at, next); next += BEAT; at = (at + 1) % (CHORDS.length * 16); }
  };
  fill(); timer = setInterval(fill, 90) as unknown as number;
}

// ---- footsteps ----

export type Ground = 'sand' | 'clay' | 'astro' | 'gravel' | 'wet';
export const groundOf = (place: string, rain: boolean): Ground =>
  place === 'astro' ? 'astro' : rain ? 'wet' : place === 'sand' || place === 'accra' ? 'sand' : place === 'market' ? 'gravel' : 'clay';
/** Filter, pitch, length and loudness of one scuff; `grit` is how much it comes in separate grains. */
const FEET: Record<Ground, { type: BiquadFilterType; freq: number; dur: number; vol: number; grit: number; thud: number }> = {
  sand: { type: 'bandpass', freq: 2100, dur: 0.11, vol: 0.34, grit: 0.35, thud: 0.05 },
  clay: { type: 'lowpass', freq: 1100, dur: 0.065, vol: 0.4, grit: 0.1, thud: 0.16 },
  astro: { type: 'lowpass', freq: 620, dur: 0.08, vol: 0.45, grit: 0, thud: 0.1 },
  gravel: { type: 'highpass', freq: 2600, dur: 0.1, vol: 0.24, grit: 0.85, thud: 0.06 },
  wet: { type: 'bandpass', freq: 3400, dur: 0.14, vol: 0.3, grit: 0.5, thud: 0.1 },
};
const scuffs = new Map<Ground, AudioBuffer[]>();
function scuff(ctx: AudioContext, ground: Ground) {
  let set = scuffs.get(ground);
  if (!set) {
    const f = FEET[ground];
    scuffs.set(ground, (set = [0, 1, 2, 3].map(() => {
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * f.dur), ctx.sampleRate), d = buf.getChannelData(0);
      let keep = 1;
      for (let i = 0; i < d.length; i++) {
        if (i % 90 === 0) keep = Math.random() < f.grit ? (Math.random() < 0.4 ? 1.8 : 0.1) : 1;
        const t = i / d.length;
        d[i] = (Math.random() * 2 - 1) * keep * Math.min(1, t * 14) * (1 - t) ** 2.4;
      }
      return buf;
    })));
  }
  return set[Math.floor(Math.random() * set.length)]!;
}

function footfall(ground: Ground, loud: number) {
  const out = output();
  if (!out) return;
  const { ctx, master } = out, f = FEET[ground];
  const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = scuff(ctx, ground); src.playbackRate.value = 0.9 + Math.random() * 0.2;
  filter.type = f.type; filter.frequency.value = f.freq; filter.Q.value = 0.7; g.gain.value = f.vol * loud;
  src.connect(filter).connect(g).connect(master); src.start();
  if (f.thud) {
    const o = ctx.createOscillator(), t = ctx.createGain(), now = ctx.currentTime;
    o.frequency.setValueAtTime(105, now); o.frequency.exponentialRampToValueAtTime(55, now + 0.05);
    t.gain.setValueAtTime(f.thud * loud, now); t.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    o.connect(t).connect(master); o.start(now); o.stop(now + 0.07);
  }
}

const FOOT = 3.6; // pitch units run between one footfall and the next, about a metre
const counted: number[] = [];
export interface Walker { step: number; vel: { x: number; y: number }; down: number; lunge: number }
/** Hear the player you steer clearly, and whoever else is near the ball faintly. */
export function footsteps(players: (Walker & { pos: { x: number; y: number } })[], mine: number, ball: { x: number; y: number }, ground: Ground) {
  players.forEach((p, i) => {
    const n = Math.floor(p.step / FOOT), was = counted[i];
    counted[i] = n;
    // a jump in the count is a new match or a set piece, not a sprint
    if (was === undefined || n <= was || n - was > 2 || p.down > 0 || p.lunge > 0) return;
    const pace = Math.hypot(p.vel.x, p.vel.y);
    if (pace < 4) return;
    const near = i === mine ? 1 : Math.max(0, 1 - Math.hypot(p.pos.x - ball.x, p.pos.y - ball.y) / 32) * 0.4;
    if (near > 0.08) footfall(ground, near * Math.min(1, 0.35 + pace / 34));
  });
}
