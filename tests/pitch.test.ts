import { describe, it, expect } from 'vitest';
import { createState, step, noControls, invite, pitchFor, FIELD, PITCHES, goalY } from '../src/game/sim';
import { rules } from '../src/game/rules';
import { readSetup } from '../src/game/online';

const seeded = () => { let n = 7; return () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646; };
const match = (teamSize: number, pitch = pitchFor(teamSize)) => createState('normal', seeded(), { ...rules, teamSize, pitch });

describe('pitch size', () => {
  it('gives more players a bigger pitch, and leaves three a side as it was', () => {
    expect([1, 2, 3, 4, 5].map(pitchFor)).toEqual([0, 0, 1, 2, 3]);
    match(3);
    expect(FIELD).toEqual({ w: 76, h: 150 });
  });
  it('keeps everyone and the ball on the pitch, each side in its own half at kick-off', () => {
    for (const teamSize of [1, 2, 3, 4, 5]) for (let pitch = 0; pitch < PITCHES.length; pitch++) {
      const s = match(teamSize, pitch);
      expect(FIELD).toEqual(PITCHES[pitch]);
      for (const p of s.players) if (!(p.team === s.kickoff && p.slot === 0)) expect(Math.abs(p.pos.y - goalY(p.team))).toBeLessThan(FIELD.h / 2 - goalY(1));
      for (let i = 0; i < 1800; i++) step(s, noControls(), 1 / 60);
      for (const thing of [...s.players, s.ball]) {
        expect(thing.pos.x).toBeGreaterThan(-8); expect(thing.pos.x).toBeLessThanOrEqual(FIELD.w);
        expect(thing.pos.y).toBeGreaterThanOrEqual(0); expect(thing.pos.y).toBeLessThanOrEqual(FIELD.h);
      }
    }
  });
  it('travels with a friend match, so both phones lay out the same pitch', () => {
    const host = match(5);
    invite(host);
    const got = readSetup({ v: 'x', rules: host.rules, level: 'normal', kits: [0, 1], names: [[], []], park: 'sand', weather: 'Clear', night: false, seed: 1 });
    expect(got!.rules.pitch).toBe(3);
    expect(readSetup({ v: 'x', rules: { ...host.rules, pitch: 99 }, level: 'normal', kits: [0, 1], names: [[], []] })!.rules.pitch).toBe(1);
  });
});
