import { describe, expect, it } from 'vitest';
import { createState, noControls, type Controls } from '../src/game/sim';
import { newShootout, shootoutStep, winnerOf, type Shootout } from '../src/game/shootout';

const seeded = (n = 5) => () => (n = (n * 16807) % 2147483647) / 2147483647;
const match = (keeper: boolean, seed: number) => createState('normal', seeded(seed), { ...createState().rules, teamSize: keeper ? 2 : 1, keeper, halfTime: false });
/** Play a whole shootout with one way of kicking and diving. */
function run(keeper: boolean, seed: number, mine: (so: Shootout) => Partial<Controls>, level = 1) {
  const s = match(keeper, seed), so = newShootout(keeper);
  const events: string[] = [];
  for (let i = 0; i < 60 * 300 && !so.done; i++) { shootoutStep(so, s, { ...noControls(), ...mine(so) }, 1 / 60, level); events.push(...s.events); }
  return { s, so, events };
}
const share = (keeper: boolean, aim: number, power: number) => {
  let in_ = 0, all = 0;
  for (let seed = 1; seed <= 40; seed++) { const { so } = run(keeper, seed * 1234567 + 89, (x) => (x.turn === 0 ? { move: { x: aim, y: 0 }, shoot: x.stage === 'aim' ? power : null } : {})); in_ += so.taken[0].reduce((a, b) => a + b, 0); all += so.taken[0].length; }
  return in_ / all;
};

describe('penalty shootout', () => {
  it('knows when it is over', () => {
    expect(winnerOf([[1, 1, 1], [0, 0, 0]])).toBe(0);
    expect(winnerOf([[1, 1], [0, 0]])).toBe(null);
    expect(winnerOf([[1, 1, 1, 1, 1], [1, 1, 1, 1, 1]])).toBe(null);
    expect(winnerOf([[1, 1, 1, 1, 1, 0], [1, 1, 1, 1, 1, 1]])).toBe(1);
    expect(winnerOf([[1, 1, 1, 1, 1, 0], [1, 1, 1, 1, 1]])).toBe(null);
  });

  it.each([true, false])('plays to a finish, turn about, keeper %s', (keeper) => {
    const { s, so, events } = run(keeper, 9, (x) => (x.turn === 0 ? { move: { x: 0.25, y: 0 }, shoot: x.stage === 'aim' ? 0.6 : null } : {}));
    expect(so.done).toBe(true);
    expect(so.winner).not.toBe(null);
    expect(Math.abs(so.taken[0].length - so.taken[1].length)).toBeLessThanOrEqual(1);
    expect(s.score).toEqual(so.taken.map((t) => t.reduce((a, b) => a + b, 0)));
    expect(events).toContain('over');
  });

  it('a well placed kick usually goes in, a blasted one goes over, and a keeper stops some', () => {
    expect(share(true, 0.75, 0.65)).toBeGreaterThan(0.55);
    expect(share(true, 0.75, 0.65)).toBeLessThan(0.97);
    expect(share(true, 0, 0.6)).toBeLessThan(share(true, 0.75, 0.65));
    expect(share(true, 0.5, 1)).toBeLessThan(0.2);
    expect(share(false, 0, 0.55)).toBeGreaterThan(0.7);
    expect(share(false, 0, 0.3)).toBeLessThan(share(false, 0, 0.55));
    expect(share(false, 1, 0.55)).toBeLessThan(share(false, 0, 0.55));
    expect(share(false, 0, 1)).toBeLessThan(0.2);
  });

  it('your dive the right way can save theirs', () => {
    let saves = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const { events } = run(true, seed * 1234567 + 89, (x) => (x.turn === 0 ? { shoot: x.stage === 'aim' ? 0.6 : null } : x.stage === 'flight' ? { move: { x: Math.sign(x.aim), y: 0 }, tackle: true } : {}));
      saves += events.filter((e) => e === 'save').length;
    }
    expect(saves).toBeGreaterThan(20);
  });
});
