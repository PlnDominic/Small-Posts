// What you can change about a player, and how it is saved on this device.
import { KITS, BIBS } from '../kits';
import { picked } from '../../game/squad';
export const HAIR = ['Low cut', 'Skin fade', 'Waves', 'Afro', 'Short twists', 'Dreadlocks', 'Braids', 'High top', 'Tied locs', 'Coils'] as const;
export type Hair = (typeof HAIR)[number];
export const FACES = ['Oval', 'Round', 'Long', 'Broad', 'Narrow', 'Square', 'Diamond', 'Tapered', 'Angular', 'Oblong', 'Soft oval', 'Strong jaw', 'Chiselled', 'Heart', 'Wide oval', 'High cheeks', 'Rounded jaw'] as const;
export const SKIN_TONES = ['#8b5a38', '#7c4a2d', '#6b3f27', '#63391f', '#56321f', '#432616', '#955d37', '#75442a'];
export const BOOTS = ['#cfcabd', '#1d1d24', '#a8461f', '#7f9230', '#8c2222', '#dc2135', '#1849bf', '#f33234', '#ebff30', '#ff9912', '#ff316b', '#b7eafa'];

export interface Custom {
  name: string; number: number; hair: number; face: number; skin: number;
  boots: number; build: number;
  jersey: number;
  beard: number; extra: number;
  bib: number; // worn over the jersey: see BIBS in kits.ts, 0 for none
}

// the six of your side, then the six of theirs
const NAMES = ['Kudom', 'Kwesi Smith', 'Lidin', 'Farbeng', 'Mawuli', 'Speezy', 'Ben', 'Cyrus', 'Suncity', 'Richie', 'Anokye', 'Damptey'];
export const MAX_SIDE = 5;
/** Players a side has to choose from: one more than can be on the pitch. */
export const SQUAD = 6;
export const PLAYERS = SQUAD * 2;
/** Where a player's starting look is kept. */
export const lookIndex = (team: number, who: number) => team * SQUAD + who;
// Assign by roster identity so a transfer or substitution never changes the look.
const rosterAvatar = [2, 0, 13, 3, 16, 1, 6, 10, 8, 9, 12, 11];
export function defaults(i: number): Custom {
  const { build, hair, face, skin, boots } = AVATARS[rosterAvatar[i]];
  return { name: NAMES[i], number: [10, 7, 4, 8, 3, 12, 9, 11, 5, 6, 2, 14][i],
    jersey: i, build, hair, face, skin, boots, beard: 0, extra: 0, bib: 0 };
}

// The first option keeps the original role-dependent variation for existing saves.
export const BEARDS = ['As the face', 'Clean shaven', 'Stubble', 'Goatee', 'Full beard'] as const;
export const EXTRAS = ['None', 'Headband', 'Wristbands', 'Captain armband', 'Ankle tape', 'Headband and wristbands'] as const;
export const BUILDS = ['Original', 'Lean', 'Powerful', 'Tall', 'Compact', 'Balanced', 'Stocky'] as const;
export function proportions(c: Custom) {
  // [broad, tall]: far enough apart to tell who is who across the pitch
  const sizes = [[1, 1], [0.9, 1.01], [1.14, 0.99], [0.96, 1.08], [1.04, 0.93], [1, 1.02], [1.17, 0.95]];
  if (c.build) return sizes[c.build];
  return [[0.93, 1.12, 0.9, 1.05, 1][(c.number + c.skin) % 5],
    [1.04, 0.94, 1.08, 0.98, 0.92][(c.number + c.face) % 5]];
}

// A preset only changes appearance. The roster and match ratings stay with the slot.
export const AVATARS = [
  { title: 'Kweku', build: 5, hair: 9, face: 0, skin: 6, boots: 5 },
  { title: 'Mensah', build: 2, hair: 1, face: 3, skin: 4, boots: 6 },
  { title: 'Tetteh', build: 3, hair: 0, face: 4, skin: 2, boots: 7 },
  { title: 'Kobby', build: 4, hair: 3, face: 1, skin: 5, boots: 9 },
  { title: 'Sena', build: 1, hair: 8, face: 2, skin: 0, boots: 11 },
  { title: 'Lidin', build: 2, hair: 7, face: 5, skin: 3, boots: 8 },
  { title: 'Ben', build: 1, hair: 4, face: 6, skin: 7, boots: 10 },
  { title: 'Cyrus', build: 3, hair: 5, face: 7, skin: 5, boots: 11 },
  { title: 'Suncity', build: 5, hair: 6, face: 8, skin: 1, boots: 6 },
  { title: 'Richie', build: 3, hair: 2, face: 9, skin: 4, boots: 9 },
  { title: 'Anokye', build: 4, hair: 1, face: 10, skin: 2, boots: 7 },
  { title: 'Damptey', build: 2, hair: 9, face: 11, skin: 5, boots: 5 },
  { title: 'Kojo', build: 3, hair: 1, face: 12, skin: 3, boots: 10 },
  { title: 'Nii', build: 1, hair: 3, face: 13, skin: 2, boots: 8 },
  { title: 'Yaw', build: 2, hair: 6, face: 14, skin: 5, boots: 7 },
  { title: 'Kwame', build: 5, hair: 8, face: 15, skin: 4, boots: 6 },
  { title: 'Kofi', build: 4, hair: 4, face: 16, skin: 0, boots: 11 },
];
export function avatarIndex(c: Custom) {
  return AVATARS.findIndex(a => a.build === c.build && a.hair === c.hair &&
    a.face === c.face && a.skin === c.skin && a.boots === c.boots);
}

const limits = { build: BUILDS.length, hair: HAIR.length, face: FACES.length, skin: SKIN_TONES.length, boots: BOOTS.length, jersey: KITS.length, beard: BEARDS.length, extra: EXTRAS.length, bib: BIBS.length };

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

// Old saves contain the entire roster even when only one jersey was edited.
// Upgrade unchanged appearances and keep names, numbers and kits independent.
function previousLook(i: number) {
  return {
    build: 0, hair: [0, 0, 0, 4, 0, 0, 1, 3, 0, 2, 1, 1][i],
    face: [0, 4, 3, 1, 2, 0, 0, 1, 4, 2, 3, 0][i],
    skin: [2, 0, 5, 1, 4, 0, 3, 0, 5, 2, 1, 3][i], boots: [3, 0, 2, 4][i % 4],
  };
}

const KEY = 'small-poles-squad-12-v4';
export function loadSquad(): Custom[] {
  let saved: unknown[] = [], version = 4;
  try {
    for (const key of [KEY, 'small-poles-squad-12-v3', 'small-poles-squad-12-v2', 'small-poles-squad-12']) {
      const data = localStorage.getItem(key);
      if (data !== null) {
        const x = JSON.parse(data);
        if (Array.isArray(x)) saved = x;
        break;
      }
      version--;
    }
  } catch { /* no storage here */ }
  return Array.from({ length: PLAYERS }, (_, i) => {
    const raw = saved[i];
    if (version === 4 || (version === 3 && i !== 10) || !raw || typeof raw !== 'object') return clean(raw, i);
    // Anokye wore Cyrus in v3. The v2 roster cycled through the first five presets.
    const old = version === 3 ? AVATARS[7] : version === 2 ? AVATARS[i % 5] : previousLook(i);
    const player = clean({ ...old, ...raw }, i);
    const unchanged = (['build', 'hair', 'face', 'skin', 'boots'] as const).every(key => player[key] === old[key]);
    if (!unchanged) return player;
    const { name, number, jersey, bib } = player;
    return { ...defaults(i), name, number, jersey, bib };
  });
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
