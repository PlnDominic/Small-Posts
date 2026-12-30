import { describe, expect, it } from 'vitest';
import { arrange, picked, squads, ROSTER, SIDE } from '../src/game/squad';
import { clean, defaults, PLAYERS } from '../src/web/three/look';
import { KITS } from '../src/web/kits';

describe('picking a team', () => {
  it('puts your six on your side and everyone else against you', () => {
    const order = arrange([11, 6, 0, 3, 9, 1]);
    expect(squads[0]!.map((p) => p.name)).toEqual(['Damptey', 'Ben', 'Kudom', 'Farbeng', 'Richie', 'Kwesi Smith']);
    expect(new Set(order).size).toBe(PLAYERS);
    expect([...squads[0]!, ...squads[1]!].map((p) => p.name).sort()).toEqual(ROSTER.map((p) => p.name).sort());
    arrange([0, 1, 2, 3, 4, 5]);
    expect(squads[1]![0]!.name).toBe('Ben');
  });
  it('only takes six different players', () => {
    expect(picked([0, 1, 2, 3, 4, 5])).toBe(true);
    for (const bad of [[0, 1, 2], [0, 0, 1, 2, 3, 4], [0, 1, 2, 3, 4, 12], 'x', null]) expect(picked(bad)).toBe(false);
    expect(SIDE).toBe(6);
  });
  it('starts every player in a different jersey, and keeps a saved one', () => {
    expect(new Set(Array.from({ length: PLAYERS }, (_, i) => defaults(i).jersey)).size).toBe(PLAYERS);
    expect(clean({ jersey: 7 }, 0).jersey).toBe(7);
    expect(clean({ jersey: KITS.length }, 2).jersey).toBe(2);
  });
});
