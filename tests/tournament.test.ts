import { describe, it, expect } from 'vitest';
import { newCup, record, opponent, champion, alive, round, levelFor, readCup, YOU, SIDES } from '../src/game/tournament';
import { KITS } from '../src/web/kits';

const seeded = (seed = 3) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

describe('community cup', () => {
  it('draws you and seven others once each', () => {
    const c = newCup(seeded());
    expect([...c.rounds[0]!].sort((a, b) => a - b)).toEqual([YOU, 0, 1, 2, 3, 4, 5, 6]);
    for (const s of SIDES) expect(KITS[s.kit]).toBeDefined();
  });
  it('can be won in three matches', () => {
    let c = newCup(seeded());
    const rand = seeded(8);
    for (let i = 0; i < 3; i++) { expect(opponent(c)).not.toBeNull(); c = record(c, 3, 1, rand); }
    expect(champion(c)).toBe(YOU);
    expect(opponent(c)).toBeNull();
  });
  it('ends for you on a loss and still names a winner', () => {
    const c = record(newCup(seeded(5)), 1, 3, seeded(6));
    expect(alive(c)).toBe(false);
    expect(champion(c)).not.toBeNull();
    expect(champion(c)).not.toBe(YOU);
    expect(c.scores.length).toBe(3);
  });
  it('gets harder round by round around your level', () => {
    let c = newCup(seeded());
    expect(levelFor(c, 'normal')).toBe('small');
    c = record(c, 3, 0, seeded());
    expect(round(c)).toBe(1);
    expect(levelFor(c, 'normal')).toBe('normal');
    expect(levelFor(c, 'expert')).toBe('expert');
  });
  it('reads back what it wrote and nothing odd', () => {
    const c = record(newCup(seeded()), 3, 2, seeded());
    expect(readCup(JSON.parse(JSON.stringify(c)))).toEqual(c);
    for (const bad of [null, {}, { rounds: [[1, 2]], scores: [] }, { rounds: [[99, 0, 1, 2, 3, 4, 5, 6]], scores: [] }]) expect(readCup(bad)).toBeNull();
  });
});
