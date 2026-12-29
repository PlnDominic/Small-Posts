// Invented team kits: no club or national colours copied, no badges, no sponsors.
export const PATTERNS = ['plain', 'stripes', 'hoops', 'halves', 'sash', 'sleeves', 'quarters', 'yoke', 'panels', 'band', 'trim', 'fade'] as const;
export type Pattern = (typeof PATTERNS)[number];
export interface Kit { name: string; main: string; second: string; pattern: Pattern; shorts: string; socks: string }

const k = (name: string, main: string, second: string, pattern: Pattern, shorts: string, socks: string): Kit => ({ name, main, second, pattern, shorts, socks });
export const KITS: readonly Kit[] = [
  k('Blue', '#1668d8', '#f4f4f0', 'sleeves', '#14213d', '#14213d'),
  k('Red', '#d22f27', '#f4f4f0', 'yoke', '#1b1b1b', '#e9e4d8'),
  k('Gold', '#f2b705', '#5b2a86', 'hoops', '#5b2a86', '#f2b705'),
  k('Lime', '#9bd01a', '#14213d', 'sash', '#14213d', '#9bd01a'),
  k('Purple', '#6c2d91', '#ff7ab8', 'panels', '#2a1238', '#ff7ab8'),
  k('White', '#f4f4f0', '#0f8a5f', 'fade', '#0f5132', '#f4f4f0'),
  k('Orange', '#ee6a12', '#14181f', 'band', '#14181f', '#ee6a12'),
  k('Teal', '#0e9c9c', '#f6e7b8', 'halves', '#f6e7b8', '#0e9c9c'),
  k('Pink', '#ec4f97', '#1c2566', 'quarters', '#1c2566', '#ec4f97'),
  k('Black', '#17191f', '#f5d20a', 'stripes', '#111111', '#f5d20a'),
  k('Green', '#14804a', '#e8e24a', 'sleeves', '#f4f4f0', '#14804a'),
  k('Sky', '#6fc3ee', '#7a1f2b', 'trim', '#f4f4f0', '#7a1f2b'),
];

/** CIELAB, so "looks alike" follows the eye rather than the numbers. */
function lab(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export const apart = (a: string, b: string) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
/** The colours that cover enough of a shirt to be taken for the team's. */
const big = (kit: Kit) => (['stripes', 'hoops', 'halves', 'quarters', 'fade'].includes(kit.pattern) ? [kit.main, kit.second] : [kit.main]);
/** Could you mix the two sides up, by day, under lights or as dots on the map? */
export function clash(a: Kit, b: Kit) {
  if (apart(a.main, b.main) < 50) return true;
  if (lab(a.main)[0] < 35 && lab(b.main)[0] < 35) return true; // two dark shirts at night
  return big(a).some((x) => big(b).some((y) => apart(x, y) < 30));
}
export const striped = (kit: Kit) => kit.pattern === 'stripes' || kit.pattern === 'hoops';
/** Every kit the other side may wear against yours. */
export const rivals = (mine: Kit) => KITS.filter((kit) => !clash(mine, kit));

/** The other side's kit: your pick for them if it cannot be mistaken for yours, else one of those that cannot. */
export function theirKit(mine: Kit, pick: number, surprise: number): Kit {
  const chosen = KITS[pick];
  if (chosen && !clash(mine, chosen)) return chosen;
  // striped sides turn up only now and then
  const free = rivals(mine), weight = (kit: Kit) => (striped(kit) ? 1 : 8);
  let at = surprise * free.reduce((sum, kit) => sum + weight(kit), 0);
  return free.find((kit) => (at -= weight(kit)) < 0) ?? free[free.length - 1];
}

/** The shirt as a CSS background, for swatches. */
export function cloth(kit: Kit) {
  const a = kit.main, b = kit.second;
  return {
    plain: a,
    stripes: `repeating-linear-gradient(90deg, ${a} 0 5px, ${b} 5px 10px)`,
    hoops: `repeating-linear-gradient(180deg, ${a} 0 4px, ${b} 4px 8px)`,
    halves: `linear-gradient(90deg, ${a} 50%, ${b} 50%)`,
    sash: `linear-gradient(60deg, ${a} 42%, ${b} 42% 58%, ${a} 58%)`,
    sleeves: `linear-gradient(90deg, ${b} 25%, ${a} 25% 75%, ${b} 75%)`,
    quarters: `conic-gradient(${a} 25%, ${b} 0 50%, ${a} 0 75%, ${b} 0)`,
    yoke: `linear-gradient(180deg, ${b} 30%, ${a} 30%)`,
    panels: `linear-gradient(90deg, ${a} 24%, ${b} 24% 38%, ${a} 38% 62%, ${b} 62% 76%, ${a} 76%)`,
    band: `linear-gradient(180deg, ${a} 38%, ${b} 38% 58%, ${a} 58%)`,
    trim: `radial-gradient(circle at 50% 0, ${b} 24%, transparent 26%), linear-gradient(90deg, ${b} 14%, ${a} 14% 86%, ${b} 86%)`,
    fade: `linear-gradient(180deg, ${a} 35%, ${b} 90%)`,
  }[kit.pattern];
}
