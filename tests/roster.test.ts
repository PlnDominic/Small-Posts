import { describe, expect, it, vi } from 'vitest';
import { arrange, picked, squads, ROSTER, SIDE } from '../src/game/squad';
import { AVATARS, avatarIndex, loadSquad, saveSquad, clean, defaults, PLAYERS } from '../src/web/three/look';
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

it('updates legacy looks without overwriting custom players or kit choices', () => {
  const original = { build: 0, hair: 0, face: 0, skin: 0, boots: 0 };
  const saved = Array(12).fill(null);
  saved[5] = { ...original, name: 'Sam', number: 23, jersey: 17 };
  saved[6] = { ...defaults(6), build: 0, hair: 8, boots: 2 };
  const store = new Map([['small-poles-squad-12', JSON.stringify(saved)]]);
  vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: store.set.bind(store) });
  try {
    const players = loadSquad();
    expect(avatarIndex(players[5])).toBe(1);
    expect(players[5]).toMatchObject({ name: 'Sam', number: 23, jersey: 17 });
    expect(players[6]).toEqual(saved[6]);
    Object.assign(players[5], original);
    saveSquad(players);
    expect(loadSquad()).toEqual(players);
  } finally { vi.unstubAllGlobals(); }
});

it('replaces repeated v2 defaults while retaining custom looks and kit edits', () => {
  const old = Array.from({ length: PLAYERS }, (_, i) => ({ ...defaults(i), ...AVATARS[i % 5] }));
  Object.assign(old[0], { number: 18, jersey: 13 });
  old[7].hair = 7;
  const store = new Map([['small-poles-squad-12-v2', JSON.stringify(old)]]);
  vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: store.set.bind(store) });
  try {
    const players = loadSquad();
    expect(players[0]).toEqual({ ...defaults(0), number: 18, jersey: 13 });
    expect(players[7].hair).toBe(7);
    expect(players[11]).toEqual(defaults(11));
    Object.assign(players[0], AVATARS[0]);
    saveSquad(players);
    expect(avatarIndex(loadSquad()[0])).toBe(0);
  } finally { vi.unstubAllGlobals(); }
});

it('updates Anokye to Kojo once and respects later preset choices', () => {
  const old = Array.from({ length: PLAYERS }, (_, i) => defaults(i));
  Object.assign(old[10], AVATARS[7], { jersey: 14, number: 22 });
  const store = new Map([['small-poles-squad-12-v3', JSON.stringify(old)]]);
  vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: store.set.bind(store) });
  try {
    const players = loadSquad();
    expect(players[10]).toMatchObject({ name: 'Anokye', jersey: 14, number: 22 });
    expect(AVATARS[avatarIndex(players[10])].title).toBe('Kojo');
    expect(players[7]).toEqual(old[7]);
    Object.assign(players[10], AVATARS[7]);
    saveSquad(players);
    expect(avatarIndex(loadSquad()[10])).toBe(7);
  } finally { vi.unstubAllGlobals(); }
});
