// The touchline's voices, worked out sample by sample: many throats with their own pitch and
// timing, shaped into open vowels. No words and no recordings of anybody.

export type Rand = () => number;

/** A resonance like the mouth's: one band-pass, applied in place to a copy. */
function formant(x: Float32Array, sr: number, freq: number, q: number): Float32Array {
  const w = (2 * Math.PI * freq) / sr, alpha = Math.sin(w) / (2 * q), a0 = 1 + alpha;
  const b0 = alpha / a0, a1 = (-2 * Math.cos(w)) / a0, a2 = (1 - alpha) / a0;
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = b0 * (x[i]! - x2) - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]!; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}

export interface Shout {
  dur: number; voices: number; pitch: [number, number];
  /** How the pitch moves over one voice's call: 1 holds, under 1 falls. */
  slide: number;
  /** Mouth shape, the two lowest resonances. */
  vowel: [number, number];
  /** Latest a voice may join, and the shortest and longest it lasts, in seconds. */
  late: number; hold: [number, number];
  calls: number; // how many times each voice calls
}

export const SHOUTS = {
  cheer: { dur: 3, voices: 46, pitch: [190, 430], slide: 1.06, vowel: [800, 1250], late: 0.35, hold: [0.9, 2.5], calls: 1 },
  ooh: { dur: 1.4, voices: 24, pitch: [180, 320], slide: 0.72, vowel: [420, 900], late: 0.12, hold: [0.6, 1.2], calls: 1 },
  groan: { dur: 1.7, voices: 22, pitch: [110, 210], slide: 0.66, vowel: [520, 880], late: 0.2, hold: [0.8, 1.4], calls: 1 },
  chatter: { dur: 9, voices: 26, pitch: [105, 290], slide: 0.92, vowel: [600, 1400], late: 8.4, hold: [0.08, 0.34], calls: 9 },
} satisfies Record<string, Shout>;

/** The samples of one shout, peaking at 0.9. */
export function shout(s: Shout, sr: number, rand: Rand = Math.random): Float32Array {
  const n = Math.floor(s.dur * sr);
  // three mouths, each a little differently shaped, so they do not ring as one
  const mouths = [0.88, 1, 1.15].map(() => new Float32Array(n));
  const between = ([a, b]: readonly [number, number] | number[]) => a! + rand() * (b! - a!);
  for (let v = 0; v < s.voices; v++) {
    const bus = mouths[v % 3]!, f0 = between(s.pitch), loud = 0.35 + rand() * 0.65;
    for (let call = 0; call < s.calls; call++) {
      const start = Math.floor(rand() * s.late * sr), len = Math.floor(between(s.hold) * sr);
      const wob = 4 + rand() * 3, deep = 0.012 + rand() * 0.02, own = f0 * (0.94 + rand() * 0.12);
      let phase = rand();
      for (let i = 0; i < len; i++) {
        const t = i / len, at = (start + i) % n; // wraps round, so a looping murmur has no seam
        const f = own * (1 + (s.slide - 1) * t) * (1 + deep * Math.sin((2 * Math.PI * wob * i) / sr));
        phase += f / sr; phase -= Math.floor(phase);
        const env = Math.min(1, t * 9) * Math.min(1, (1 - t) * 3);
        bus[at]! += (1 - 2 * phase + (rand() - 0.5) * 0.9) * env * loud; // a throat and its breath
      }
    }
  }
  const out = new Float32Array(n);
  mouths.forEach((bus, m) => {
    const k = [0.88, 1, 1.15][m]!;
    const low = formant(bus, sr, s.vowel[0] * k, 5), high = formant(bus, sr, s.vowel[1] * k, 7);
    for (let i = 0; i < n; i++) out[i]! += low[i]! + 0.6 * high[i]!;
  });
  const peak = out.reduce((m, x) => Math.max(m, Math.abs(x)), 1e-6);
  for (let i = 0; i < n; i++) out[i]! *= 0.9 / peak;
  return out;
}

/** A spatter of hand claps. */
export function claps(dur: number, many: number, sr: number, rand: Rand = Math.random): Float32Array {
  const out = new Float32Array(Math.floor(dur * sr));
  for (let c = 0; c < many; c++) {
    const at = Math.floor(rand() * (out.length - sr * 0.03)), loud = 0.25 + rand() * 0.55, len = Math.floor(sr * (0.008 + rand() * 0.012));
    let was = 0;
    for (let i = 0; i < len; i++) {
      const white = rand() * 2 - 1;
      out[at + i]! += (white - was) * 0.5 * loud * (1 - i / len) ** 2; // thinned, so it snaps
      was = white;
    }
  }
  return out;
}
