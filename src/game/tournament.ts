// The community cup: eight invented sides, three knockout rounds. Pure: it keeps the draw and the
// results, and plays out the matches you are not in. Your own matches are played by sim.ts.
import type { Difficulty } from './rules';

/** `kit` is a position in the kit list; `strength` weighs the matches played without you. */
export const SIDES = [
  { name: 'Gutter Kings', kit: 1, strength: 4 }, { name: 'Chale Boys', kit: 6, strength: 3 }, { name: 'Waakye United', kit: 10, strength: 3 },
  { name: 'Kiosk Rangers', kit: 7, strength: 2 }, { name: 'Harmattan FC', kit: 2, strength: 5 }, { name: 'Trotro Athletic', kit: 9, strength: 4 },
  { name: 'Borehole City', kit: 11, strength: 2 },
] as const;
export const YOU = -1;
export const ROUNDS = ['Quarter-final', 'Semi-final', 'Final'] as const;

export interface Cup {
  /** Who is still in at each round, in playing order: pairs meet. `rounds[3]` holds the winner. */
  rounds: number[][];
  scores: string[][]; // one line for each match of a finished round
}
export const newCup = (rand: () => number): Cup => {
  const order = [YOU, ...SIDES.map((_, i) => i)];
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j]!, order[i]!]; }
  return { rounds: [order], scores: [] };
};
export const round = (c: Cup) => c.rounds.length - 1;
export const champion = (c: Cup) => (round(c) === ROUNDS.length ? c.rounds[ROUNDS.length]![0]! : null);
export const alive = (c: Cup) => c.rounds[round(c)]!.includes(YOU);
export function opponent(c: Cup): number | null {
  const now = c.rounds[round(c)]!, at = now.indexOf(YOU);
  return round(c) >= ROUNDS.length || at < 0 ? null : now[at ^ 1]!;
}

const LEVELS: Difficulty[] = ['small', 'normal', 'senior', 'expert'];
/** Sides get harder as the cup goes on, around the level you picked. */
export const levelFor = (c: Cup, picked: Difficulty): Difficulty => LEVELS[Math.max(0, Math.min(3, LEVELS.indexOf(picked) + round(c) - 1))]!;

function playOut(a: number, b: number, goals: number, rand: () => number) {
  const wins = rand() < SIDES[a]!.strength / (SIDES[a]!.strength + SIDES[b]!.strength);
  const lost = Math.floor(rand() * goals);
  return { winner: wins ? a : b, line: wins ? `${goals}-${lost}` : `${lost}-${goals}` };
}

/** Your result is in: settle the other ties and move everyone up a round. */
export function record(c: Cup, yours: number, theirs: number, rand: () => number, goals = 3): Cup {
  if (opponent(c) === null || yours === theirs) return c;
  const now = c.rounds[round(c)]!, next: number[] = [], lines: string[] = [];
  for (let i = 0; i < now.length; i += 2) {
    const a = now[i]!, b = now[i + 1]!;
    if (a === YOU || b === YOU) {
      next.push(yours > theirs ? YOU : a === YOU ? b : a);
      lines.push(a === YOU ? `${yours}-${theirs}` : `${theirs}-${yours}`);
    } else { const r = playOut(a, b, goals, rand); next.push(r.winner); lines.push(r.line); }
  }
  let cup: Cup = { rounds: [...c.rounds, next], scores: [...c.scores, lines] };
  // once you are out, the rest is played out so there is a winner to name
  while (!next.includes(YOU) && champion(cup) === null) {
    const left = cup.rounds[round(cup)]!, on: number[] = [], res: string[] = [];
    for (let i = 0; i < left.length; i += 2) { const r = playOut(left[i]!, left[i + 1]!, goals, rand); on.push(r.winner); res.push(r.line); }
    cup = { rounds: [...cup.rounds, on], scores: [...cup.scores, res] };
  }
  return cup;
}

/** Anything read back from storage is checked before it is used. */
export function readCup(raw: unknown): Cup | null {
  const c = raw as Cup | null;
  const side = (n: unknown) => Number.isInteger(n) && (n as number) >= YOU && (n as number) < SIDES.length;
  if (!c || !Array.isArray(c.rounds) || !Array.isArray(c.scores) || c.rounds.length < 1 || c.rounds.length > 4 || c.scores.length !== c.rounds.length - 1) return null;
  if (!c.rounds.every((r, i) => Array.isArray(r) && r.length === 8 >> i && r.every(side))) return null;
  if (!c.scores.every((r) => Array.isArray(r) && r.every((s) => typeof s === 'string' && /^\d{1,2}-\d{1,2}$/.test(s)))) return null;
  return c;
}
