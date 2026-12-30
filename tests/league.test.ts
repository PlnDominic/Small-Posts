import { describe, expect, it } from 'vitest';
import { newLeague, fixtures, record, table, opponent, over, readLeague, DAYS } from '../src/game/league';
import { YOU } from '../src/game/tournament';

const seeded = (n = 3) => () => (n = (n * 16807) % 2147483647) / 2147483647;

describe('league season', () => {
  it('everyone meets everyone once', () => {
    const l = newLeague(seeded(1234)), met = new Set<string>();
    for (let d = 0; d < DAYS; d++) {
      const today = fixtures(l, d);
      expect(new Set(today.flat()).size).toBe(8);
      for (const tie of today) met.add([...tie].sort().join());
    }
    expect(met.size).toBe(28);
  });

  it('a season runs to seven matches and the table adds up', () => {
    let l = newLeague(seeded(99));
    const rand = seeded(5);
    while (!over(l)) l = record(l, 3, 1, rand);
    expect(opponent(l)).toBe(null);
    const t = table(l);
    expect(t[0]!.side).toBe(YOU);
    expect(t[0]).toMatchObject({ played: 7, won: 7, lost: 0, points: 21, for: 21, against: 7 });
    expect(t.reduce((n, r) => n + r.points, 0)).toBe(28 * 3);
    expect(record(l, 3, 0, rand)).toBe(l);
    expect(readLeague(JSON.parse(JSON.stringify(l)))).toEqual(l);
  });

  it('throws away a save that has been tampered with', () => {
    const l = newLeague(seeded(7));
    expect(readLeague(null)).toBe(null);
    expect(readLeague({ ...l, order: [1, 1, 1, 1, 1, 1, 1, 1] })).toBe(null);
    expect(readLeague({ ...l, results: [[['a', 0]]] })).toBe(null);
  });
});
