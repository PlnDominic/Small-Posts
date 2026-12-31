import { setKickoff } from '../src/game/sim';
import { FORMATIONS } from '../src/game/rules';
import { describe, expect, it } from 'vitest';
import { createState, give, skill, shoot, tackle, step, noControls, helper, type State, type Controls } from '../src/game/sim';
import { rules } from '../src/game/rules';

const seeded = (n = 7) => () => (n = (n * 16807) % 2147483647) / 2147483647;
const open = (extra: Partial<typeof rules> = {}, rand = seeded()): State => {
  const s = createState('normal', rand, { ...rules, halfTime: false, ...extra });
  s.phase = 'play'; s.timer = 0;
  s.players.forEach((p, i) => (p.pos = { x: p.team ? 8 : 68, y: 30 + i * 5 }));
  return s;
};
const me = (s: State) => s.players[s.active]!;
const foe = (s: State) => s.players.find((p) => p.team === 1)!;
const run = (s: State, seconds: number, c: Partial<Controls> = {}) => { for (let t = 0; t < seconds; t += 1 / 60) step(s, { ...noControls(), ...c }, 1 / 60); };
const ready = (s: State) => { const p = me(s); p.pos = { x: 38, y: 90 }; p.face = { x: 0, y: -1 }; give(s, p); return p; };

describe('dribbling', () => {
  it('puts it through the legs of a player close ahead', () => {
    const s = open({}, () => 0.1); const p = ready(s); foe(s).pos = { x: 38, y: 83 };
    expect(skill(s, p, { x: 0, y: -1 })).toBe(true);
    expect(p.act).toBe(7); expect(s.ball.owner).toBe(null); expect(foe(s).open).toBeGreaterThan(0);
  });
  it('steps over with no stick, drags back when pointed behind', () => {
    const a = open(); const p = ready(a); skill(a, p, { x: 0, y: 0 }); expect(p.act).toBe(5);
    const b = open(); const q = ready(b); skill(b, q, { x: 0, y: 1 }); expect(q.act).toBe(8);
    expect(q.face.y).toBeGreaterThan(0); expect(b.ball.owner).toBe(q);
  });
});

describe('shielding and battles', () => {
  it('turns their back on the defender and keeps the ball on the far side', () => {
    const s = open(); const p = ready(s); foe(s).pos = { x: 38, y: 79 }; foe(s).stun = 9;
    run(s, 0.6, { shield: true });
    expect(p.shield).toBe(1); expect(p.face.y).toBeGreaterThan(0.7);
    expect(s.ball.pos.y).toBeGreaterThan(p.pos.y);
  });
  it('side by side, a tackle is a shoulder challenge and the stronger side of the dice wins the ball', () => {
    const s = open({}, () => 0); const p = ready(s); const o = foe(s);
    p.vel = { x: 0, y: -20 }; o.pos = { x: 44, y: 90 }; o.face = { x: 0, y: -1 }; o.vel = { x: 0, y: -20 };
    tackle(s, o);
    expect(o.act).toBe(11); expect(o.lunge).toBe(0); expect(p.stumble).toBeGreaterThan(0); expect(s.ball.owner).toBe(null);
  });
});

describe('shooting', () => {
  const hit = (style?: 'finesse' | 'low' | 'power') => {
    const s = open({}, () => 0.5); const p = ready(s); p.pos = { x: 30, y: 60 }; give(s, p);
    shoot(s, p, { x: 0, y: 0 }, 0.8, style);
    return s.swing!;
  };
  it('drives it low, curls a finesse, and winds up longer for power', () => {
    const plain = hit(), low = hit('low'), curl = hit('finesse'), power = hit('power');
    expect(low.lift).toBe(0); expect(low.speed).toBeGreaterThan(plain.speed);
    expect(curl.spin).not.toBe(0); expect(curl.speed).toBeLessThan(plain.speed);
    expect(power.speed).toBeGreaterThan(plain.speed); expect(power.t).toBeGreaterThan(plain.t);
  });
  it('holding Shoot lifts the ball into the air and it still goes in; a tap stays low', () => {
    for (const assist of [true, false]) for (const y of [40, 55, 75]) {
      const flight = (power: number) => {
        const s = open({ assist }, () => 0.5); const p = ready(s); p.pos = { x: 38, y }; give(s, p);
        shoot(s, p, { x: 0, y: 0 }, power, power >= 1 ? 'power' : undefined);
        let top = 0; for (let i = 0; i < 120 && !s.score[0]; i++) { run(s, 1 / 60); top = Math.max(top, s.ball.z); }
        return { top, goal: s.score[0] };
      };
      const full = flight(1);
      expect(full.top, `height from ${y}`).toBeGreaterThan(2);
      expect(full.top).toBeLessThan(6);
      expect(full.goal, `goal from ${y} assist ${assist}`).toBe(1);
      const held = flight(0.6);
      expect(held.top, `held from ${y}`).toBeGreaterThan(1.5);
      expect(held.goal).toBe(1);
      if (assist) expect(flight(0.1).top).toBeLessThan(1.5);
    }
  });
  it('a finesse shot still ends up in the goal', () => {
    for (const x of [26, 38, 50]) {
      const s = open({ assist: true }, () => 0.5); const p = ready(s); p.pos = { x, y: 55 }; give(s, p);
      shoot(s, p, { x: 0, y: 0 }, 0.6, 'finesse');
      run(s, 1.6);
      expect(s.score[0], `from ${x}`).toBe(1);
    }
  });
});

describe('team mates and tactics', () => {
  it('Help sends a second player at whoever has it', () => {
    const chase = (help: boolean) => {
      const s = open(); const o = foe(s); o.pos = { x: 38, y: 70 }; o.stun = 9; give(s, o);
      step(s, { ...noControls(), help: true }, 1 / 60);
      const h = helper(s, 0)!;
      expect(h).not.toBe(me(s)); expect(h.team).toBe(0);
      run(s, 0.6, { help });
      return Math.hypot(h.pos.x - s.ball.pos.x, h.pos.y - s.ball.pos.y);
    };
    expect(chase(true)).toBeLessThan(chase(false));
  });
  it('a called run takes team-mates further forward', () => {
    const forward = (call: boolean) => {
      const s = open(); ready(s);
      step(s, { ...noControls(), run: call }, 1 / 60);
      run(s, 1.5);
      return Math.min(...s.players.filter((p) => p.team === 0 && p !== me(s)).map((p) => p.pos.y));
    };
    expect(forward(true)).toBeLessThan(forward(false));
  });
  it('your side lines up in the formation chosen', () => {
    // players at each depth, deepest first: the side not kicking off
    const shape = (teamSize: number, formation: number) => {
      const s = createState('normal', seeded(), { ...rules, teamSize, formation });
      setKickoff(s, 1);
      const ys = s.players.filter((p) => p.team === 0).map((p) => Math.round(p.pos.y));
      return [...new Set(ys)].sort((a, b) => b - a).map((y) => ys.filter((o) => o === y).length).join('-');
    };
    for (const [size, list] of Object.entries(FORMATIONS))
      list.forEach((f, i) => { if (!f.includes('0')) expect(shape(Number(size), i)).toBe(f); });
  });
});

describe('winning on time', () => {
  const at = (score: [number, number]) => {
    const s = open({ goalsToWin: 99 }); s.score = [...score]; s.time = 0.01;
    run(s, 0.1);
    return s;
  };
  it('gives the match to the side with more goals when the clock runs out', () => {
    expect(at([4, 2]).phase).toBe('over');
    expect(at([1, 5]).phase).toBe('over');
  });
  it('plays on for the next goal when level', () => {
    const s = at([2, 2]);
    expect(s.phase).not.toBe('over'); expect(s.suddenDeath).toBe(true);
  });
  it('does not stop early however many goals go in', () => {
    const s = open({ goalsToWin: 99 }); s.score = [7, 0];
    run(s, 0.5);
    expect(s.phase).toBe('play');
  });
});
