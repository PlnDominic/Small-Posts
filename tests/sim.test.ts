import { describe, it, expect } from 'vitest';
import { createState, step, noControls, crossedGoal, goalY, FIELD, type State } from '../src/game/sim';
import { rules } from '../src/game/rules';
import { v, dist } from '../src/game/vec';

const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const run = (s: State, seconds: number) => { for (let i = 0; i < seconds * 60; i++) step(s, noControls(), 1 / 60); };
const playing = () => { const s = createState('normal', seeded(), { ...rules, goat: false, carEvery: [999, 999] }); run(s, 4); return s; };

describe('goals', () => {
  const y = goalY(1);
  it('counts a ball between the stones from the front', () => expect(crossedGoal(v(50, y + 2), v(50, y - 2), 1)).toBe(true));
  it('ignores a ball from behind the posts', () => expect(crossedGoal(v(50, y - 2), v(50, y + 2), 1)).toBe(false));
  it('ignores a ball wide of the stones', () => expect(crossedGoal(v(70, y + 2), v(70, y - 2), 1)).toBe(false));
});

describe('house rules', () => {
  it('gives the ball to the other side after a gutter ball', () => {
    const s = playing();
    s.ball.owner = null; s.ball.lastTouch = 0; s.ball.pos = v(1.7, 75); s.ball.vel = v(-60, 0);
    for (const p of s.players) p.cooldown = 1;
    run(s, 0.1);
    expect(s.phase).toBe('gutter');
    expect(s.kickoff).toBe(1);
    run(s, 3.2);
    expect((s.ball as { owner: { team: number } | null }).owner?.team).toBe(1);
  });
  it('plays next goal wins when darkness comes level', () => {
    const s = playing();
    s.time = 0.01;
    run(s, 0.1);
    expect(s.suddenDeath).toBe(true);
    expect(s.phase).not.toBe('over');
  });
  it('ends the match when darkness comes and one side leads', () => {
    const s = playing();
    s.score = [1, 0]; s.time = 0.01;
    run(s, 0.1);
    expect(s.phase).toBe('over');
  });
  it('keeps defenders out of their own goal mouth', () => {
    const s = playing();
    s.ball.owner = null; s.ball.pos = v(90, 75);
    const p = s.players[s.rules.teamSize + 1];
    p.pos = v(FIELD.w / 2, goalY(1));
    run(s, 0.05);
    expect(dist(p.pos, v(FIELD.w / 2, goalY(1)))).toBeGreaterThanOrEqual(s.rules.noKeeperRadius - 0.01);
  });
});

describe('a whole match', () => {
  it('finishes by itself with everything on the pitch', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const s = createState('normal', seeded(seed * 991));
      let goals = 0;
      for (let i = 0; i < 60 * 900 && s.phase !== 'over'; i++) {
        step(s, noControls(), 1 / 60);
        goals = s.score[0] + s.score[1];
        for (const p of s.players) expect(Number.isFinite(p.pos.x + p.pos.y)).toBe(true);
      }
      expect(s.phase).toBe('over');
      expect(goals).toBeGreaterThan(0);
    }
  });
});

describe('set pieces and passing', () => {
  it('lets your chosen player take the kickoff', () => {
    const s = createState('normal', seeded(), { ...rules, goat: false, carEvery: [999, 999] });
    s.taker = 2;
    run(s, 1.7);
    expect(s.ball.owner?.slot).toBe(2);
  });
  it('sends a through ball ahead of a teammate and records who scores', () => {
    const s = playing();
    const me = s.players[0];
    s.ball.owner = me; s.active = 0;
    for (const o of s.players) if (o.team === 1) o.pos = v(95, 10 + o.slot * 8); // nobody in the way
    step(s, { ...noControls(), through: true }, 1 / 60);
    expect(s.ball.owner).toBeNull();
    expect(s.events).toContain('pass');
    expect(s.lastPlayer).toBe(0);
  });
});

describe('ball and body', () => {
  it('takes a moment to reach full pace', () => {
    const s = playing();
    const me = s.players[s.active];
    me.vel = v();
    step(s, { ...noControls(), move: v(1, 0), sprint: true }, 1 / 60);
    expect(me.vel.x).toBeLessThan(5);
  });
  it('lifts a hard shot, brings it down again and lets it bounce', () => {
    const s = playing();
    const me = s.players[0];
    s.ball.owner = me; s.active = 0;
    for (const o of s.players) if (o !== me) o.pos = v(95, 10 + o.slot * 8);
    step(s, { ...noControls(), shoot: 1 }, 1 / 60);
    let high = 0;
    for (let i = 0; i < 240; i++) { step(s, noControls(), 1 / 60); high = Math.max(high, s.ball.z); }
    expect(high).toBeGreaterThan(2);
    expect(s.ball.z).toBeLessThan(1);
  });
});
