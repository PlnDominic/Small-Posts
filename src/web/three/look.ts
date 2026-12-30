// What you can change about a player, and how it is saved on this device.
import { KITS } from '../kits';
import { picked } from '../../game/squad';
export const HAIR = ['Low cut', 'Skin fade', 'Waves', 'Afro', 'Short twists', 'Dreadlocks', 'Braids'] as const;
export type Hair = (typeof HAIR)[number];
export const FACES = ['Oval', 'Round', 'Long', 'Broad', 'Narrow'] as const;
export const SKIN_TONES = ['#9a6844', '#80502f', '#6b3f27', '#5b351d', '#4a2a17', '#37200f'];
export const BOOTS = ['#cfcabd', '#1d1d24', '#a8461f', '#7f9230', '#8c2222'];

export interface Custom {
  name: string; number: number; hair: number; face: number; skin: number;
  boots: number;
  /** which of the jerseys in KITS is this player's own */
  jersey: number;
}

// the six of your side, then the six of theirs
const NAMES = ['Kudom', 'Kwesi Smith', 'Lidin', 'Farbeng', 'Mawuli', 'Speezy', 'Ben', 'Cyrus', 'Suncity', 'Richie', 'Anokye', 'Damptey'];
export const MAX_SIDE = 5;
/** Players a side has to choose from: one more than can be on the pitch. */
export const SQUAD = 6;
export const PLAYERS = SQUAD * 2;
/** Where a player's starting look is kept. */
export const lookIndex = (team: number, who: number) => team * SQUAD + who;
/** Twelve different people to start with. */
export const defaults = (i: number): Custom => ({
  name: NAMES[i], number: [10, 7, 4, 8, 3, 12, 9, 11, 5, 6, 2, 14][i], hair: [0, 0, 0, 4, 0, 0, 1, 3, 0, 2, 1, 1][i], face: [0, 4, 3, 1, 2, 0, 0, 1, 4, 2, 3, 0][i],
  skin: [2, 0, 5, 1, 4, 0, 3, 0, 5, 2, 1, 3][i], boots: [3, 0, 2, 4][i % 4], jersey: i, // twelve jerseys, one each to start with
});

const limits = { hair: HAIR.length, face: FACES.length, skin: SKIN_TONES.length, boots: BOOTS.length, jersey: KITS.length };

/** Anything read back from storage is checked before it is used. */
export function clean(raw: unknown, i: number): Custom {
  const out = defaults(i), r = (raw ?? {}) as Record<string, unknown>;
  if (typeof r.name === 'string' && r.name.trim()) out.name = r.name.trim().slice(0, 12).trim();
  if (Number.isInteger(r.number) && (r.number as number) >= 1 && (r.number as number) <= 99) out.number = r.number as number;
  for (const key of Object.keys(limits) as (keyof typeof limits)[]) {
    const n = r[key];
    if (Number.isInteger(n) && (n as number) >= 0 && (n as number) < limits[key]) out[key] = n as number;
  }
  return out;
}

const KEY = 'small-poles-squad-12';
export function loadSquad(): Custom[] {
  let saved: unknown[] = [];
  try { const x = JSON.parse(localStorage.getItem(KEY) ?? '[]'); if (Array.isArray(x)) saved = x; } catch { /* no storage here */ }
  return Array.from({ length: PLAYERS }, (_, i) => clean(saved[i], i)); // an older save holds the first six
}
export function saveSquad(squad: Custom[]) {
  try { localStorage.setItem(KEY, JSON.stringify(squad)); } catch { /* kept for this visit only */ }
}

const TEAM = 'small-poles-team';
/** The six you picked, as places in the list of twelve. */
export function loadTeam(): number[] {
  try { const x: unknown = JSON.parse(localStorage.getItem(TEAM) ?? 'null'); if (picked(x)) return x; } catch { /* no storage here */ }
  return [0, 1, 2, 3, 4, 5];
}
export function saveTeam(team: number[]) {
  try { localStorage.setItem(TEAM, JSON.stringify(team)); } catch { /* kept for this visit only */ }
}
