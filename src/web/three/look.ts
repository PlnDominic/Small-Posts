// What you can change about a player, and how it is saved on this device.
export const HAIR = ['Low cut', 'Skin fade', 'Waves', 'Afro', 'Short twists', 'Dreadlocks', 'Braids'] as const;
export type Hair = (typeof HAIR)[number];
export const FACES = ['Oval', 'Round', 'Long', 'Broad', 'Narrow'] as const;
export const SKIN_TONES = ['#9a6844', '#80502f', '#6b3f27', '#5b351d', '#4a2a17', '#37200f'];
export const BOOTS = ['#cfcabd', '#1d1d24', '#a8461f', '#7f9230', '#8c2222'];

export interface Custom {
  name: string; number: number; hair: number; face: number; skin: number;
  boots: number;
}

const NAMES = ['Kofi', 'Ekow', 'Yaw', 'Fiifi', 'Kojo', 'Kwesi', 'Nii', 'Selorm', 'Ato', 'Ebo'];
export const MAX_SIDE = 5;
/** Where a player's starting look is kept: the fifth of each side came later, so sits at the end. */
export const lookIndex = (team: number, slot: number) => (slot < 4 ? team * 4 + slot : 8 + team);
/** Ten different people to start with. */
export const defaults = (i: number): Custom => ({
  name: NAMES[i], number: [10, 7, 4, 8, 9, 11, 5, 6, 3, 2][i], hair: [0, 5, 0, 4, 1, 3, 0, 2, 0, 1][i], face: [0, 4, 3, 1, 2, 0, 1, 4, 2, 3][i],
  skin: [2, 0, 5, 1, 3, 0, 5, 2, 4, 1][i], boots: [3, 0, 2, 4][i % 4],
});

const limits = { hair: HAIR.length, face: FACES.length, skin: SKIN_TONES.length, boots: BOOTS.length };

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
