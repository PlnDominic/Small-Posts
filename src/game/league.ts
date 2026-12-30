// The league season: you and the seven invented sides, each meeting once, over seven match days.
// Pure: it keeps the fixtures and results and plays out the matches you are not in. A match level
// at dark goes to the next goal, so nobody draws: three points for a win.
import { SIDES, YOU } from './tournament';

export interface League {
  order: number[]; // the draw; fixtures follow from it
  results: [number, number][][]; // per played day, goals for each fixture, first side first
}
const N = SIDES.length + 1;
export const DAYS = N - 1;

export const newLeague = (rand: () => number): League => {
  const order = [YOU, ...SIDES.map((_, i) => i)];
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j]!, order[i]!]; }
  return { order, results: [] };
};

/** Who meets whom on a day: one side stays put and the rest move round it. */
export function fixtures(l: League, day: number): [number, number][] {
  const [still, ...rest] = l.order;
  const turn = rest.map((_, i) => rest[(i + day) % rest.length]!);
  const line = [still!, ...turn];
  return Array.from({ length: N / 2 }, (_, i) => [line[i]!, line[N - 1 - i]!]);
}
export const day = (l: League) => l.results.length;
export const over = (l: League) => day(l) >= DAYS;
export function opponent(l: League): number | null {
  if (over(l)) return null;
  const tie = fixtures(l, day(l)).find((t) => t.includes(YOU))!;
  return tie[0] === YOU ? tie[1] : tie[0];
}

/** Your result is in: play out the rest of the day. */
export function record(l: League, yours: number, theirs: number, rand: () => number, goals = 3): League {
  if (opponent(l) === null || yours === theirs) return l;
  const results = fixtures(l, day(l)).map(([a, b]): [number, number] => {
    if (a === YOU) return [yours, theirs];
    if (b === YOU) return [theirs, yours];
    const wins = rand() < SIDES[a]!.strength / (SIDES[a]!.strength + SIDES[b]!.strength), lost = Math.floor(rand() * goals);
    return wins ? [goals, lost] : [lost, goals];
  });
  return { order: l.order, results: [...l.results, results] };
}

export interface Row { side: number; played: number; won: number; lost: number; for: number; against: number; points: number }
/** Points, then goal difference, then goals scored; level on all three, the order of the draw. */
export function table(l: League): Row[] {
  const rows = new Map(l.order.map((side) => [side, { side, played: 0, won: 0, lost: 0, for: 0, against: 0, points: 0 }]));
  l.results.forEach((scores, d) => fixtures(l, d).forEach((tie, i) => tie.forEach((side, k) => {
    const row = rows.get(side)!, mine = scores[i]![k]!, other = scores[i]![1 - k]!;
    row.played++; row.for += mine; row.against += other;
    if (mine > other) { row.won++; row.points += 3; } else row.lost++;
  })));
  return [...rows.values()].sort((a, b) => b.points - a.points || (b.for - b.against) - (a.for - a.against) || b.for - a.for);
}

/** Anything read back from storage is checked before it is used. */
export function readLeague(raw: unknown): League | null {
  const l = raw as League | null;
  if (!l || !Array.isArray(l.order) || !Array.isArray(l.results) || l.results.length > DAYS) return null;
  const all = [YOU, ...SIDES.map((_, i) => i)];
  if (l.order.length !== N || !all.every((s) => l.order.includes(s))) return null;
  const goals = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < 100;
  if (!l.results.every((d) => Array.isArray(d) && d.length === N / 2 && d.every((t) => Array.isArray(t) && t.length === 2 && t.every(goals)))) return null;
  return l;
}
