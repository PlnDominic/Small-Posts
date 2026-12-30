import { describe, expect, it } from 'vitest';
import { newCareer, record, table, upgrade, points, playerRatings, readCareer, title, legend, STAGES, XP_PER_POINT, MAX_LEVEL } from '../src/game/career';

const half = () => 0.5;

describe('street career', () => {
  it('starts unknown and modest', () => {
    const c = newCareer();
    expect(title(c)).toBe('Unknown'); expect(points(c)).toBe(0);
    expect(playerRatings(c, 'Ama').pace).toBe(50);
  });
  it('earns experience and buys upgrades', () => {
    let c = newCareer();
    const r = record(c, 3, 1, 2, half);
    expect(r.earned).toBe(30 + 50 + 60 + 30); c = r.career;
    expect(points(c)).toBe(Math.floor(c.xp / XP_PER_POINT));
    const up = upgrade(c, 'speed');
    expect(playerRatings(up, 'Ama').pace).toBe(56); expect(points(up)).toBe(points(c) - 1);
    expect(upgrade(newCareer(), 'speed').up.speed).toBe(0);
    expect(upgrade({ ...c, xp: 99999, up: { ...c.up, speed: MAX_LEVEL } }, 'speed').up.speed).toBe(MAX_LEVEL);
  });
  it('moves you up when you top the league, and keeps you there when you do not', () => {
    let c = newCareer();
    for (let i = 0; i < 3; i++) c = record(c, 3, 0, 1, half).career;
    expect(c.stage).toBe(1); expect(c.days).toEqual([]);
    for (let i = 0; i < 3; i++) c = record(c, 0, 3, 0, half).career;
    expect(c.stage).toBe(1);
    for (let n = 0; n < 40 && !legend(c); n++) c = record(c, 3, 0, 1, half).career;
    expect(legend(c)).toBe(true); expect(title(c)).toBe('Street legend');
    expect(c.stage).toBe(STAGES.length);
  });
  it('keeps a table of four', () => {
    const c = record(newCareer(), 3, 1, 0, half).career;
    const rows = table(c);
    expect(rows).toHaveLength(4);
    expect(rows.reduce((n, r) => n + r.played, 0)).toBe(4);
  });
  it('refuses anything odd read back', () => {
    const c = newCareer();
    expect(readCareer(JSON.parse(JSON.stringify(c)))).toEqual(c);
    expect(readCareer({ ...c, stage: 99 })).toBeNull();
    expect(readCareer({ ...c, up: { speed: 100 } })).toBeNull();
    expect(readCareer(null)).toBeNull();
  });
});
