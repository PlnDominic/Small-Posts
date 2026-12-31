import { describe, expect, it } from 'vitest';
import { createState, give, step, noControls, tackle, type State, type Controls } from '../src/game/sim';
import { rules } from '../src/game/rules';

const open = (assist = true): State => {
  const s = createState('normal', () => 0.5, { ...rules, halfTime: false, assist });
  s.phase = 'play'; s.timer = 0;
  s.players.forEach((p, i) => { p.pos = { x: p.team ? 8 : 68, y: 30 + i * 5 }; p.stun = p.team ? 99 : 0; });
  return s;
};
const me = (s: State) => s.players[s.active]!;
const run = (s: State, seconds: number, c: Partial<Controls> = {}) => { for (let t = 0; t < seconds; t += 1 / 60) step(s, { ...noControls(), ...c }, 1 / 60); };

describe('tackling answers the press', () => {
  it('pokes at a ball just behind instead of sliding away from it', () => {
    for (const assist of [true, false]) {
      const s = open(assist), p = me(s);
      p.pos = { x: 38, y: 90 }; p.face = { x: 0, y: -1 };
      s.ball.owner = null; s.ball.pos = { x: 38, y: 94 }; s.ball.vel = { x: 0, y: 0 };
      tackle(s, p);
      expect(p.slide, `assist ${assist}`).toBe(false);
      expect(p.face.y).toBeGreaterThan(0.9);
    }
  });
  it('still wins the ball straight after losing it', () => {
    const s = open(), p = me(s), o = s.players.find((q) => q.team === 1)!;
    p.pos = { x: 38, y: 90 }; p.face = { x: 0, y: -1 }; p.cooldown = 0.6;
    o.pos = { x: 38, y: 80 }; o.face = { x: 0, y: 1 }; give(s, o);
    s.ball.pos = { x: 38, y: 85 };
    run(s, 1 / 60, { tackle: true });
    run(s, 0.3);
    expect(s.ball.owner).not.toBe(o);
  });
});

describe('pressing early while a pass is coming', () => {
  const incoming = () => {
    const s = open(), p = me(s);
    p.pos = { x: 38, y: 90 }; p.face = { x: 0, y: -1 };
    s.ball.owner = null; s.ball.pos = { x: 38, y: 112 }; s.ball.vel = { x: 0, y: -45 }; s.lastPlayer = 1;
    s.expect = { p: s.active, t: 1.8 };
    return { s, p };
  };
  for (const [name, press] of [['Pass', { swap: true }], ['Shoot', { tackle: true }]] as const)
    it(`${name} is kept and played first time, without changing player`, () => {
      const { s, p } = incoming();
      run(s, 1 / 60, press);
      expect(me(s)).toBe(p); expect(p.lunge).toBeLessThanOrEqual(0);
      let struck = false;
      for (let i = 0; i < 90 && !struck; i++) { run(s, 1 / 60); struck = s.events.includes('kick') || s.events.includes('pass') || !!s.swing; }
      expect(struck).toBe(true);
    });
});
