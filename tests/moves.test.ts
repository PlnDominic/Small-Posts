import { describe, expect, it } from 'vitest';
import { createState, step, noControls, give, chip, strike, skill, aerial, invite, goalY, FIELD, type State } from '../src/game/sim';
import { pack, unpack, cleanControls, hold, used } from '../src/game/online';

const DT = 1 / 60;
const seeded = (n = 7) => () => (n = (n * 16807) % 2147483647) / 2147483647;
/** A match in play with everyone parked out of the way. */
function open(seed = 7): State {
  const s = createState('normal', seeded(seed));
  s.phase = 'play';
  s.players.forEach((p, i) => { p.pos = { x: 6 + i * 5, y: FIELD.h - 4 }; p.think = 1e9; });
  return s;
}
const me = (s: State) => s.players[s.active]!;

describe('new moves', () => {
  it('a chip goes over the man and can still score', () => {
    const s = open(); const p = me(s), target = goalY(1);
    p.pos = { x: FIELD.w / 2, y: target + 40 }; p.face = { x: 0, y: -1 }; give(s, p);
    const foe = s.players.find((q) => q.team === 1)!;
    foe.pos = { x: FIELD.w / 2, y: target + 26 };
    chip(s, p, { x: 0, y: -1 });
    let top = 0, taken = false;
    for (let i = 0; i < 240 && s.phase === 'play'; i++) { step(s, noControls(), DT); top = Math.max(top, s.ball.z); taken ||= s.ball.owner?.team === 1; }
    expect(top).toBeGreaterThan(5.5);
    expect(taken).toBe(false);
    expect(s.score[0]).toBe(1);
  });

  it('a high ball is headed, a low one volleyed, and one on the floor neither', () => {
    for (const [z, kind] of [[7, 'head'], [3, 'volley'], [0, null]] as const) {
      const s = open(); const p = me(s);
      p.pos = { x: 30, y: 60 };
      Object.assign(s.ball, { pos: { x: 33, y: 60 }, z, owner: null });
      expect(aerial(s, p)).toBe(kind);
      expect(strike(s, p, { x: 0, y: -1 }, false)).toBe(!!kind);
      if (kind) { expect(s.events).toContain(kind); expect(Math.hypot(s.ball.vel.x, s.ball.vel.y)).toBeGreaterThan(30); expect(p.actT).toBeGreaterThan(0); }
    }
  });

  it('Shoot pressed just before the ball arrives still heads it', () => {
    const s = open(); const p = me(s);
    p.pos = { x: 38, y: 60 }; p.face = { x: 0, y: -1 };
    Object.assign(s.ball, { pos: { x: 38, y: 47 }, vel: { x: 0, y: 30 }, z: 6.5, vz: 6, owner: null });
    const seen: string[] = [];
    step(s, { ...noControls(), tackle: true }, DT); seen.push(...s.events);
    for (let i = 0; i < 30; i++) { step(s, noControls(), DT); seen.push(...s.events); }
    expect(seen).toContain('head');
    expect(p.slide && p.lunge > 0).toBe(false);
  });

  it('skill: a sideways cut keeps the ball, forward at a man lifts it over him, then it needs a rest', () => {
    const s = open(); const p = me(s);
    p.pos = { x: 38, y: 80 }; p.face = { x: 0, y: -1 }; give(s, p);
    expect(skill(s, p, { x: 1, y: 0 })).toBe(true);
    expect(p.act).toBe(6); expect(s.ball.owner).toBe(p);
    expect(skill(s, p, { x: -1, y: 0 })).toBe(false);
    const t = open(); const q = me(t);
    q.pos = { x: 38, y: 80 }; q.face = { x: 0, y: -1 }; give(t, q);
    t.players.find((o) => o.team === 1)!.pos = { x: 38, y: 68 };
    skill(t, q, { x: 0, y: -1 });
    expect(q.act).toBe(4); expect(t.ball.owner).toBe(null); expect(t.ball.vz).toBeGreaterThan(0);
  });

  it('the friend on the other phone sees the move and can ask for one', () => {
    const s = open(); const p = me(s); give(s, p); skill(s, p, { x: 1, y: 0 });
    const guest = createState('normal', seeded());
    expect(unpack(JSON.parse(JSON.stringify(pack(s, s.events))), guest)).toBe(true);
    const i = (s.players.indexOf(p) + s.players.length / 2) % s.players.length;
    expect(guest.players[i]!.act).toBe(6);
    expect(guest.events).toContain('skill');
    const c = cleanControls({ shoot: 0.5, chip: true, skill: true });
    expect(c.chip && c.skill).toBe(true);
    const kept = hold(c, noControls());
    expect(kept.chip && kept.skill).toBe(true);
    expect(used(kept).skill).toBe(false);
  });

  it('computer players use the moves in ordinary matches', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const s = createState('expert', seeded(seed * 97));
      for (let i = 0; i < 60 * 90 && s.phase !== 'over'; i++) { step(s, noControls(), DT); s.events.forEach((e) => seen.add(e)); }
    }
    expect([...seen]).toEqual(expect.arrayContaining(['chip', 'skill']));
    expect(seen.has('head') || seen.has('volley')).toBe(true);
  });

  it('a friend stays in step through a match full of the new moves', () => {
    const rand = seeded(41), host = createState('normal', seeded(11)), guest = createState('normal', seeded(12));
    invite(host); invite(guest);
    const press = () => cleanControls(JSON.parse(JSON.stringify({ move: { x: rand() * 2 - 1, y: rand() * 2 - 1 }, shoot: rand() < 0.03 ? rand() : null, chip: rand() < 0.4, pass: rand() < 0.02, skill: rand() < 0.03, tackle: rand() < 0.04, swap: rand() < 0.01 })));
    const half = host.players.length / 2, seen = new Set<string>();
    let events: typeof host.events = [];
    for (let i = 0; i < 60 * 150 && host.phase !== 'over' && host.phase !== 'half'; i++) {
      step(host, press(), DT, press());
      events.push(...host.events);
      if (i % 3) continue;
      expect(unpack(JSON.parse(JSON.stringify(pack(host, events))), guest)).toBe(true);
      events.forEach((e) => seen.add(e)); events = [];
      host.players.forEach((p, k) => {
        const g = guest.players[(k + half) % (half * 2)]!;
        expect(g.act).toBe(p.act);
        expect(g.pos.x).toBeCloseTo(p.pos.x, 1);
        expect(FIELD.h - g.pos.y).toBeCloseTo(p.pos.y, 1);
      });
      expect(guest.score).toEqual([host.score[1], host.score[0]]);
    }
    expect([...seen]).toEqual(expect.arrayContaining(['skill', 'chip']));
  });
});

describe('holding Press', () => {
  it.each([1, -1])('closes down a carrier facing %i and steals without sliding', facing => {
    const s = open();
    const defender = me(s);
    const carrier = s.players.find(p => p.team === 1)!;
    defender.pos = { x: 38, y: 95 };
    carrier.pos = { x: 38, y: 70 };
    carrier.face = { x: 0, y: facing };
    give(s, carrier);
    const controls = { ...noControls(), press: true };
    step(s, controls, DT);
    expect(defender.vel.y).toBeLessThan(0);
    expect(s.ball.owner).toBe(carrier);
    for (let i = 0; i < 180 && s.ball.owner === carrier; i++) step(s, controls, DT);
    expect(s.ball.owner).toBe(defender);
    expect(defender.lunge).toBe(0);
    step(s, controls, DT);
    expect(s.ball.owner).toBe(defender);
  });

  it('keeps online pressure active until release', () => {
    const down = cleanControls({ press: true });
    expect(used(down).press).toBe(true);
    expect(hold(down, cleanControls({ press: false })).press).toBe(false);
  });
});
