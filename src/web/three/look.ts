// What you can change about a player, and how it is saved on this device.
export const HAIR = ['Low cut', 'Skin fade', 'Waves', 'Afro', 'Short twists', 'Dreadlocks', 'Braids'] as const;
export type Hair = (typeof HAIR)[number];
export const FACES = ['Oval', 'Round', 'Long', 'Broad', 'Narrow'] as const;
export const SKIN_TONES = ['#8b5a38', '#7c4a2d', '#6b3f27', '#63391f', '#56321f', '#432616'];
export const SHIRTS = ['#1668d8', '#f2b705', '#1e8449', '#f4f4f0', '#6c2d91', '#111318'];
export const SHORTS = ['#14213d', '#111111', '#f4f4f0', '#5b3a1e', '#0f5132'];
export const SOCKS = ['#14213d', '#f4f4f0', '#f2b705', '#111111', '#1668d8'];
export const BOOTS = ['#e8e4da', '#1d1d24', '#e2571e', '#d6f23a', '#c02a2a'];

export interface Custom {
  name: string; number: number; hair: number; face: number; skin: number;
  shirt: number; shorts: number; socks: number; boots: number;
}

const NAMES = ['Kofi', 'Ekow', 'Yaw', 'Fiifi', 'Kojo', 'Kwesi', 'Nii', 'Selorm', 'Ato', 'Ebo'];
export const MAX_SIDE = 5;
/** Where a player's starting look is kept: the fifth of each side came later, so sits at the end. */
export const lookIndex = (team: number, slot: number) => (slot < 4 ? team * 4 + slot : 8 + team);
/** Ten different people to start with. */
export const defaults = (i: number): Custom => ({
  name: NAMES[i], number: [10, 7, 4, 8, 9, 11, 5, 6, 3, 2][i], hair: [1, 5, 0, 4, 2, 6, 3, 0, 2, 1][i], face: [0, 4, 3, 1, 2, 0, 1, 4, 2, 3][i],
  skin: [2, 1, 4, 0, 3, 2, 5, 1, 3, 4][i], shirt: 0, shorts: 0, socks: 0, boots: i % 2 ? 0 : 1,
});

const limits = { hair: HAIR.length, face: FACES.length, skin: SKIN_TONES.length, shirt: SHIRTS.length, shorts: SHORTS.length, socks: SOCKS.length, boots: BOOTS.length };

/** Anything read back from storage is checked before it is used. */
export function clean(raw: unknown, i: number): Custom {
  const out = defaults(i), r = (raw ?? {}) as Record<string, unknown>;
  if (typeof r.name === 'string' && r.name.trim()) out.name = r.name.trim().slice(0, 10);
  if (Number.isInteger(r.number) && (r.number as number) >= 1 && (r.number as number) <= 99) out.number = r.number as number;
  for (const key of Object.keys(limits) as (keyof typeof limits)[]) {
    const n = r[key];
    if (Number.isInteger(n) && (n as number) >= 0 && (n as number) < limits[key]) out[key] = n as number;
  }
  return out;
}

const KEY = 'small-posts-squad';
export function loadSquad(): Custom[] {
  let saved: unknown[] = [];
  try { const x = JSON.parse(localStorage.getItem(KEY) ?? '[]'); if (Array.isArray(x)) saved = x; } catch { /* no storage here */ }
  return [0, 1, 2, 3, 4].map((slot) => clean(saved[slot], lookIndex(0, slot)));
}
export function saveSquad(squad: Custom[]) {
  try { localStorage.setItem(KEY, JSON.stringify(squad)); } catch { /* kept for this visit only */ }
}
