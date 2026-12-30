// Street career: you start unknown and work up through neighbourhood leagues across Ghana.
// Pure: it keeps your results, experience and upgrades and plays out the matches you are not in.
// The sides are invented.
import type { Difficulty } from './rules';
import type { Ratings } from './squad';

export interface Side { name: string; kit: number; strength: number }
export interface Stage { city: string; area: string; park: string; night: boolean; level: Difficulty; sides: [Side, Side, Side] }
const s = (name: string, kit: number, strength: number): Side => ({ name, kit, strength });

export const STAGES: readonly Stage[] = [
  { city: 'Kumasi', area: 'Asawase', park: 'kumasi', night: false, level: 'small', sides: [s('Zongo Boys', 3, 2), s('Tanker Rangers', 6, 2), s('Station Youth', 7, 3)] },
  { city: 'Tema', area: 'Community 4', park: 'astro', night: true, level: 'normal', sides: [s('Harbour Strikers', 11, 3), s('Site B United', 2, 2), s('Container FC', 9, 3)] },
  { city: 'Takoradi', area: 'Kojokrom', park: 'clay', night: false, level: 'normal', sides: [s('Rail Line FC', 1, 3), s('Fishing Harbour', 7, 4), s('Hill Top Boys', 10, 3)] },
  { city: 'Tamale', area: 'Aboabo', park: 'village', night: false, level: 'senior', sides: [s('Savannah Youth', 2, 4), s('Aboabo Lions', 6, 4), s('Moto Kings', 9, 3)] },
  { city: 'Accra', area: 'Nima', park: 'accra', night: true, level: 'senior', sides: [s('Highway Stars', 8, 4), s('Nima Masters', 4, 5), s('Kokomlemle FC', 3, 4)] },
  { city: 'Accra', area: 'Jamestown finals', park: 'sand', night: true, level: 'expert', sides: [s('Lighthouse Boys', 9, 5), s('Bukom Warriors', 1, 5), s('Old Fort Legends', 2, 6)] },
];
const TITLES = ['Unknown', 'Local name', 'Area champion', 'Harbour favourite', 'Northern star', 'City star', 'Street legend'];
export const DAYS = 3;

export const SKILLS = ['speed', 'strength', 'shooting', 'control'] as const;
export type Skill = (typeof SKILLS)[number];
export const MAX_LEVEL = 8, XP_PER_POINT = 120;

export interface Career {
  stage: number; // STAGES.length once you have won them all
  /** This season's match days: your goals, theirs, then the other match. */
  days: [number, number, number, number][];
  xp: number; up: Record<Skill, number>;
  matches: number; wins: number; goals: number; // goals are your own player's
}
export const newCareer = (): Career => ({ stage: 0, days: [], xp: 0, up: { speed: 0, strength: 0, shooting: 0, control: 0 }, matches: 0, wins: 0, goals: 0 });

export const legend = (c: Career) => c.stage >= STAGES.length;
export const title = (c: Career) => TITLES[Math.min(c.stage, STAGES.length)]!;
/** The league you are in: after the last one is won, you may keep playing it. */
export const stage = (c: Career) => STAGES[Math.min(c.stage, STAGES.length - 1)]!;
export const points = (c: Career) => Math.max(0, Math.floor(c.xp / XP_PER_POINT) - SKILLS.reduce((sum, k) => sum + c.up[k], 0));

export function upgrade(c: Career, k: Skill): Career {
  if (!points(c) || c.up[k] >= MAX_LEVEL) return c;
  return { ...c, up: { ...c.up, [k]: c.up[k] + 1 } };
}

/** What your player can do: modest to begin with, very good when every upgrade is bought. */
export function playerRatings(c: Career, name: string): Ratings {
  const { speed, strength, shooting, control } = c.up;
  const pace = 50 + speed * 6;
  return {
    name, role: title(c),
    pace, accel: pace, shot: 50 + shooting * 6, pass: 54 + control * 4, control: 50 + control * 6,
    tackle: 48 + strength * 5, strength: 48 + strength * 6, stamina: 62 + speed * 3, keeping: 40,
    height: 1, width: 1,
  };
}

// each day, the side you meet and the two who meet each other
export const opponent = (c: Career) => stage(c).sides[c.days.length % DAYS]!;
const others = (day: number): [number, number] => [(day + 1) % 3, (day + 2) % 3];

export interface Row { name: string; you: boolean; played: number; points: number; for: number; against: number }
export function table(c: Career): Row[] {
  const rows: Row[] = [{ name: 'Your side', you: true, played: 0, points: 0, for: 0, against: 0 },
    ...stage(c).sides.map((x) => ({ name: x.name, you: false, played: 0, points: 0, for: 0, against: 0 }))];
  const add = (row: Row, mine: number, theirs: number) => { row.played++; row.for += mine; row.against += theirs; if (mine > theirs) row.points += 3; };
  c.days.forEach(([mine, theirs, a, b], day) => {
    add(rows[0]!, mine, theirs); add(rows[1 + day]!, theirs, mine);
    const [x, y] = others(day);
    add(rows[1 + x]!, a, b); add(rows[1 + y]!, b, a);
  });
  return rows.sort((a, b) => b.points - a.points || (b.for - b.against) - (a.for - a.against) || b.for - a.for);
}

export interface Report { career: Career; earned: number; levelled: number; season: 'on' | 'won' | 'lost'; place: number }

/** A finished match: experience for it, the other result, and at the end of a season, up or again. */
export function record(c: Career, mine: number, theirs: number, own: number, rand: () => number, goals = 3): Report {
  if (mine === theirs) return { career: c, earned: 0, levelled: 0, season: 'on', place: 0 };
  const earned = 30 + (mine > theirs ? 50 : 0) + own * 30 + mine * 10;
  const day = c.days.length % DAYS, sides = stage(c).sides;
  const [x, y] = others(day), first = rand() < sides[x]!.strength / (sides[x]!.strength + sides[y]!.strength), lost = Math.floor(rand() * goals);
  const played: Career = {
    ...c, days: [...c.days, [mine, theirs, first ? goals : lost, first ? lost : goals]],
    xp: c.xp + earned, matches: c.matches + 1, wins: c.wins + (mine > theirs ? 1 : 0), goals: c.goals + own,
  };
  const levelled = Math.floor(played.xp / XP_PER_POINT) - Math.floor(c.xp / XP_PER_POINT);
  const place = table(played).findIndex((r) => r.you) + 1;
  if (played.days.length < DAYS) return { career: played, earned, levelled, season: 'on', place };
  const won = place === 1;
  return { career: { ...played, days: [], stage: won ? Math.min(STAGES.length, c.stage + 1) : c.stage }, earned, levelled, season: won ? 'won' : 'lost', place };
}

/** Anything read back from storage is checked before it is used. */
export function readCareer(raw: unknown): Career | null {
  const c = raw as Career | null;
  const whole = (n: unknown, most: number) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= most;
  if (!c || !whole(c.stage, STAGES.length) || !whole(c.xp, 1_000_000) || !whole(c.matches, 100_000) || !whole(c.wins, 100_000) || !whole(c.goals, 100_000)) return null;
  if (!c.up || !SKILLS.every((k) => whole(c.up[k], MAX_LEVEL))) return null;
  if (!Array.isArray(c.days) || c.days.length >= DAYS || !c.days.every((d) => Array.isArray(d) && d.length === 4 && d.every((n) => whole(n, 99)))) return null;
  return c;
}
