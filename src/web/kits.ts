// Invented team kits: no club or national colours copied, no badges, no sponsors.
export const PATTERNS = ['plain', 'halves', 'sleeves', 'quarters', 'yoke', 'trim', 'fade'] as const;
export type Pattern = (typeof PATTERNS)[number];
export interface Kit { name: string; main: string; second: string; pattern: Pattern; shorts: string; socks: string }

const k = (name: string, main: string, second: string, pattern: Pattern, shorts: string, socks: string): Kit => ({ name, main, second, pattern, shorts, socks });
export const KITS: readonly Kit[] = [
  k('Blue', '#1668d8', '#f4f4f0', 'sleeves', '#14213d', '#14213d'),
  k('Red', '#d22f27', '#f4f4f0', 'yoke', '#1b1b1b', '#e9e4d8'),
  k('Gold', '#f2b705', '#5b2a86', 'sleeves', '#5b2a86', '#f2b705'),
  k('Lime', '#9bd01a', '#14213d', 'yoke', '#14213d', '#9bd01a'),
  k('Purple', '#6c2d91', '#ff7ab8', 'fade', '#2a1238', '#ff7ab8'),
  k('White', '#f4f4f0', '#0f8a5f', 'fade', '#0f5132', '#f4f4f0'),
  k('Orange', '#ee6a12', '#14181f', 'fade', '#14181f', '#ee6a12'),
  k('Teal', '#0e9c9c', '#f6e7b8', 'halves', '#f6e7b8', '#0e9c9c'),
  k('Pink', '#ec4f97', '#1c2566', 'quarters', '#1c2566', '#ec4f97'),
  k('Black', '#17191f', '#f5d20a', 'yoke', '#111111', '#f5d20a'),
  k('Green', '#14804a', '#e8e24a', 'sleeves', '#f4f4f0', '#14804a'),
  k('Sky', '#6fc3ee', '#7a1f2b', 'trim', '#f4f4f0', '#7a1f2b'),
  k('Ivory', '#fbfaf7', '#191c24', 'trim', '#f7f6f2', '#faf9f6'),
  k('Cobalt', '#14549f', '#f8fafc', 'yoke', '#235da6', '#16478d'),
  k('Pearl', '#f3f3f5', '#272830', 'plain', '#ebecef', '#f4f5f7'),
  k('Lagoon', '#fafbfc', '#00addb', 'trim', '#00a4d6', '#fafbfc'),
  k('Surge', '#0a61ec', '#090f27', 'fade', '#191a1f', '#fafbfc'),
  k('Jade', '#161719', '#00c48e', 'fade', '#161719', '#fafbfc'),
  k('Slate', '#252833', '#edf1fa', 'fade', '#15171e', '#fafbfc'),
];

/** Bibs to pull on over a jersey. The first is none. */
export const BIBS = [
  { name: 'None', color: '' }, { name: 'Orange', color: '#ff7a00' }, { name: 'Yellow', color: '#f7e11a' }, { name: 'Green', color: '#3fd65a' },
  { name: 'Pink', color: '#ff4fa3' }, { name: 'Sky', color: '#35c4f5' }, { name: 'Red', color: '#e02f2f' }, { name: 'White', color: '#eeeeea' }, { name: 'Purple', color: '#8a46d6' },
  { name: 'Volt lime', color: '#aaff18' },
  { name: 'Turquoise', color: '#00d9c5' }, { name: 'Black', color: '#17191e' },
] as const;

/** CIELAB, so "looks alike" follows the eye rather than the numbers. */
function lab(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export const apart = (a: string, b: string) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
/** The colours that cover enough of a shirt to be taken for the team's. */
const big = (kit: Kit) => (['halves', 'quarters', 'fade'].includes(kit.pattern) ? [kit.main, kit.second] : [kit.main]);
/** Could you mix the two sides up, by day, under lights or as dots on the map? */
export function clash(a: Kit, b: Kit) {
  if (apart(a.main, b.main) < 50) return true;
  if (lab(a.main)[0] < 35 && lab(b.main)[0] < 35) return true; // two dark shirts at night
  return big(a).some((x) => big(b).some((y) => apart(x, y) < 30));
}
/** Every kit the other side may wear against yours. */
export const rivals = (mine: Kit) => KITS.filter((kit) => !clash(mine, kit));

/** The other side's kit: your pick for them if it cannot be mistaken for yours, else one of those that cannot. */
export function theirKit(mine: Kit, pick: number, surprise: number): Kit {
  const chosen = KITS[pick];
  if (chosen && !clash(mine, chosen)) return chosen;
  const free = rivals(mine);
  return free[Math.floor(surprise * free.length) % free.length];
}

/** The shirt as a CSS background, for swatches. */
export function cloth(kit: Kit) {
  const a = kit.main, b = kit.second;
  if (kit.name === 'Jade') return `linear-gradient(${a} 23%, ${b} 66%, #f4f5f6 98%)`;
  return {
    plain: a,
    halves: `linear-gradient(90deg, ${a} 50%, ${b} 50%)`,
    sleeves: `linear-gradient(90deg, ${b} 25%, ${a} 25% 75%, ${b} 75%)`,
    quarters: `conic-gradient(${a} 25%, ${b} 0 50%, ${a} 0 75%, ${b} 0)`,
    yoke: `linear-gradient(180deg, ${b} 30%, ${a} 30%)`,
    trim: `radial-gradient(circle at 50% 0, ${b} 24%, transparent 26%), linear-gradient(90deg, ${b} 14%, ${a} 14% 86%, ${b} 86%)`,
    fade: `linear-gradient(180deg, ${a} 35%, ${b} 90%)`,
  }[kit.pattern];
}

/** Yours and theirs, where the shirts do not say: the ring at each player's feet. */
export const TEAM_COLOURS = ['#2f8cff', '#ff4d3d'] as const;

/** Street clothes: what each man of a squad left home in, yours in bright colours and theirs in dark
 * ones so the sides still read apart. Shirt, shorts. */
export const STREET: readonly (readonly (readonly [string, string])[])[] = [
  [['#f2b705', '#3a4a6b'], ['#f4f1e8', '#6b4f2a'], ['#ee6a12', '#1f2430'], ['#7fd0e8', '#54585f'], ['#f58bb4', '#2f3d2a'], ['#a8d84a', '#22303f']],
  [['#23272f', '#8a7a5c'], ['#5a1f33', '#2b3445'], ['#1c2b52', '#6e6a63'], ['#2f4a34', '#1a1a1d'], ['#4a2f63', '#7b5b3a'], ['#4d4f55', '#14213d']],
];

/** What people wear in the neighbourhood: long trousers or shorts, long sleeves, tees and vests. No numbers, no sides. */
export const STREETWEAR: readonly { top: string; bottom: string; sleeves: 'long' | 'tee' | 'none'; legs: 'long' | 'short'; shoes: string }[] = [
  { top: '#2f3a56', bottom: '#8a7a5c', sleeves: 'long', legs: 'long', shoes: '#f4f4f0' },
  { top: '#f4f1e8', bottom: '#2b4a78', sleeves: 'none', legs: 'long', shoes: '#23232a' },
  { top: '#b3432f', bottom: '#23262d', sleeves: 'tee', legs: 'long', shoes: '#f4f4f0' },
  { top: '#1f6f5c', bottom: '#6b4f2a', sleeves: 'long', legs: 'short', shoes: '#2b4a78' },
  { top: '#23232a', bottom: '#54585f', sleeves: 'none', legs: 'short', shoes: '#8a2f24' },
  { top: '#e0a526', bottom: '#1c2b52', sleeves: 'long', legs: 'long', shoes: '#23232a' },
  { top: '#7fa9c9', bottom: '#3d3a36', sleeves: 'tee', legs: 'short', shoes: '#d9d2c6' },
  { top: '#6d3b5e', bottom: '#3a5a8c', sleeves: 'none', legs: 'long', shoes: '#23232a' },
];
