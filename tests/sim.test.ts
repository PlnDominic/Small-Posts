import { describe, it, expect } from 'vitest';
import { createState, step, noControls, crossedGoal, goalY, FIELD, type State } from '../src/game/sim';
import { rules } from '../src/game/rules';
import { v, dist } from '../src/game/vec';

const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const run = (s: State, seconds: number) => { for (let i = 0; i < seconds * 60; i++) step(s, noControls(), 1 / 60); };
const playing = () => { const s = createState('normal', seeded(), { ...rules, goat: false, carEvery: [999, 999] }); run(s, 4); return s; };

describe('goals', () => {
  const y = goalY(1);
  it('counts a ball between the stones from the front', () => expect(crossedGoal(v(38, y + 2), v(38, y - 2), 1)).toBe(true));
  it('ignores a ball from behind the posts', () => expect(crossedGoal(v(38, y - 2), v(38, y + 2), 1)).toBe(false));
  it('ignores a ball wide of the stones', () => expect(crossedGoal(v(58, y + 2), v(58, y - 2), 1)).toBe(false));
});

describe('house rules', () => {
  it('gives the ball to the other side after a gutter ball', () => {
    const s = playing();
    s.ball.owner = null; s.ball.lastTouch = 0; s.ball.pos = v(1.7, 75); s.ball.vel = v(-60, 0);
    for (const p of s.players) p.cooldown = 1;
    run(s, 0.1);
    expect(s.phase).toBe('gutter');
    expect(s.kickoff).toBe(1);
    run(s, 1.5);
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
    for (const o of s.players) if (o.team === 1) o.pos = v(70, 10 + o.slot * 8); // nobody in the way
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
    for (const o of s.players) if (o !== me) o.pos = v(70, 10 + o.slot * 8);
    step(s, { ...noControls(), shoot: 1 }, 1 / 60);
    let high = 0;
    for (let i = 0; i < 240; i++) { step(s, noControls(), 1 / 60); high = Math.max(high, s.ball.z); }
    expect(high).toBeGreaterThan(2);
    expect(s.ball.z).toBeLessThan(1);
  });
});

describe('players and the keeper', () => {
  const clear = (s: State, keep: number[]) => s.players.forEach((o, i) => { if (!keep.includes(i)) o.pos = v(70, 20 + i * 12); });
  it('tires with sprinting', () => {
    const s = playing();
    const me = s.players[s.active];
    clear(s, [s.active]); s.swapLock = 99; s.phase = 'play'; s.ball.owner = null; s.ball.pos = v(38, 140); s.ball.vel = v(); s.ball.z = s.ball.vz = 0;
    for (let i = 0; i < 150; i++) step(s, { ...noControls(), move: v(i % 100 < 50 ? 1 : -1, 0), sprint: true }, 1 / 60);
    expect(me.energy).toBeLessThan(0.99);
  });
  it('gives a free kick for a lunge through the back', () => {
    const s = playing();
    const victim = s.players[0], by = s.players[s.rules.teamSize];
    clear(s, [0, s.rules.teamSize]);
    victim.pos = v(38, 70); victim.face = v(0, -1); victim.cooldown = 0; s.ball.owner = victim; s.active = 0;
    by.pos = v(38, 75); by.face = v(0, -1); by.lunge = 0.2; by.cooldown = 0; by.stun = 0;
    step(s, noControls(), 1 / 60);
    expect(s.phase).toBe('foul');
    expect(s.kickoff).toBe(0);
    run(s, 2.6);
    expect(s.phase).not.toBe('foul');
  });
  it('lets a keeper, when chosen, stand in goal and stop a shot', () => {
    const s = createState('normal', seeded(), { ...rules, keeper: true, goat: false, carEvery: [999, 999] });
    run(s, 4);
    const back = s.players[s.rules.teamSize * 2 - 1];
    clear(s, [s.rules.teamSize * 2 - 1]);
    s.ball.owner = null; s.ball.pos = v(38, 45); s.ball.vel = v(0, -60); s.ball.z = 0; s.lastPlayer = 0;
    back.pos = v(38, goalY(1) + 5); back.cooldown = 0; back.stun = 0;
    let saved = false;
    for (let i = 0; i < 60; i++) { step(s, noControls(), 1 / 60); saved ||= s.events.includes('save'); }
    expect(saved).toBe(true);
    expect(s.score[0]).toBe(0);
  });
  it('lofts a held pass into the air', () => {
    const s = playing();
    s.ball.owner = s.players[0]; s.active = 0;
    clear(s, [0, 1]); s.players[1].pos = v(70, 40);
    step(s, { ...noControls(), pass: true, loft: true }, 1 / 60);
    run(s, 0.2);
    expect(s.ball.z).toBeGreaterThan(1);
  });
});

describe('contact', () => {
  it('puts the carrier on the ground after a slide from the front, then lets them up', () => {
    const s = playing();
    const victim = s.players[0], by = s.players[s.rules.teamSize];
    s.players.forEach((o, i) => { if (i !== 0 && i !== s.rules.teamSize) o.pos = v(70, 20 + i * 12); });
    victim.pos = v(38, 70); victim.face = v(0, -1); victim.vel = v(); victim.cooldown = 0; s.ball.owner = victim; s.ball.pos = v(38, 68); s.active = 0; s.phase = 'play';
    by.pos = v(38, 63.5); by.face = v(0, 1); by.lunge = 0.2; by.cooldown = 0; by.stun = 0;
    step(s, noControls(), 1 / 60);
    expect(victim.down).toBeGreaterThan(0.5);
    run(s, 1.2);
    expect(victim.down).toBeLessThanOrEqual(0);
  });
});
