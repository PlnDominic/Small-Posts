import { describe, it, expect } from 'vitest';
import { createState, step, noControls, give, crossedGoal, goalY, secondHalf, substitute, bench, ratings, invite, FIELD, GOAL, type State, LOFT_AT } from '../src/game/sim';
import { rules } from '../src/game/rules';
import { v, dist } from '../src/game/vec';

const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const run = (s: State, seconds: number) => { for (let i = 0; i < seconds * 60; i++) step(s, noControls(), 1 / 60); };
const s0 = rules;
const playing = () => { const s = createState('normal', seeded()); run(s, 4); return s; };

describe('goals', () => {
  const y = goalY(1);
  it('counts a ball between the posts from the front', () => expect(crossedGoal(v(38, y + 2), v(38, y - 2), 1)).toBe(true));
  it('ignores a ball from behind the posts', () => expect(crossedGoal(v(38, y - 2), v(38, y + 2), 1)).toBe(false));
  it('ignores a ball wide of the posts', () => expect(crossedGoal(v(58, y + 2), v(58, y - 2), 1)).toBe(false));
});

describe('the goal frame', () => {
  const y = goalY(1), mid = FIELD.w / 2;
  /** A loose ball fired at the far goal, nobody near it. */
  const fire = (x: number, z: number, vy = -70, from = y + 8) => {
    const s = playing();
    for (const p of s.players) { p.pos = v(p.team ? 6 : 70, 75); p.cooldown = 5; }
    Object.assign(s.ball, { owner: null, lastTouch: 0, pos: v(x, from), vel: v(0, vy), z, vz: z ? 32.7 * 0.06 : 0, spin: 0 });
    const seen: string[] = [];
    for (let i = 0; i < 60; i++) { step(s, noControls(), 1 / 60); seen.push(...s.events); }
    return { s, seen };
  };
  it('scores through the mouth and keeps the ball in the net', () => {
    const { s, seen } = fire(mid, 0);
    expect(s.score[0]).toBe(1);
    expect(seen).toContain('net');
    expect(s.ball.pos.y).toBeLessThan(y);
    expect(s.ball.pos.y).toBeGreaterThan(y - GOAL.depth);
  });
  it('is no goal over the bar', () => expect(fire(mid, GOAL.height + 2).s.score[0]).toBe(0));
  it('comes back off the bar', () => {
    const { s, seen } = fire(mid, GOAL.height - 0.5);
    expect(seen).toContain('post');
    expect(s.score[0]).toBe(0);
  });
  it('comes back off a post', () => {
    const { s, seen } = fire(mid + s0.goalHalf, 0);
    expect(seen).toContain('post');
    expect(s.score[0]).toBe(0);
  });
  it('does not let the ball in through the back or the side of the net', () => {
    const back = fire(mid, 0, 40, y - 10);
    expect(back.s.score[0]).toBe(0);
    expect(back.s.ball.pos.y).toBeLessThanOrEqual(y - GOAL.depth);
    const s = playing();
    for (const p of s.players) { p.pos = v(p.team ? 6 : 70, 75); p.cooldown = 5; }
    Object.assign(s.ball, { owner: null, lastTouch: 1, pos: v(mid - 12, y - 2), vel: v(40, 0), z: 0, vz: 0, spin: 0 });
    run(s, 0.5);
    expect(s.ball.pos.x).toBeLessThanOrEqual(mid - s.rules.goalHalf);
  });
  it('keeps players out of the frame', () => {
    const s = playing();
    s.players[1].pos = v(mid, y - 1.5);
    run(s, 0.05);
    const d = y - s.players[1].pos.y;
    expect(d <= -0.99 || d >= GOAL.depth + 1.99).toBe(true);
  });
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
        secondHalf(s);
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
    const s = createState('normal', seeded());
    s.taker = 2;
    run(s, 1.7);
    expect(s.ball.owner?.slot).toBe(2);
  });
  it('sends a through ball ahead of a teammate and records who scores', () => {
    const s = playing();
    const me = s.players[0];
    give(s, me); s.active = 0;
    for (const o of s.players) if (o.team === 1) o.pos = v(70, 10 + o.slot * 8); // nobody in the way
    s.players[1].pos = v(10, me.pos.y - 30); // a runner well away, so the ball is seen to travel
    step(s, { ...noControls(), through: true }, 1 / 60);
    expect(s.ball.owner).toBe(me); // the leg is still coming through
    const heard: string[] = [];
    for (let i = 0; i < 6; i++) { step(s, noControls(), 1 / 60); heard.push(...s.events); }
    expect(s.ball.owner).toBeNull();
    expect(heard).toContain('pass');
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
    give(s, me); s.active = 0;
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
    victim.pos = v(38, 70); victim.face = v(0, -1); victim.cooldown = 0; give(s, victim); s.active = 0;
    by.pos = v(38, 75); by.face = v(0, -1); by.lunge = 0.2; by.cooldown = 0; by.stun = 0;
    step(s, noControls(), 1 / 60);
    expect(s.phase).toBe('foul');
    expect(s.kickoff).toBe(0);
    run(s, 2.6);
    expect(s.phase).not.toBe('foul');
  });
  it('lets a keeper, when chosen, stand in goal and stop a shot', () => {
    const s = createState('normal', seeded(), { ...rules, keeper: true });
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
    give(s, s.players[0]); s.active = 0;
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
    victim.pos = v(38, 70); victim.face = v(0, -1); victim.vel = v(); victim.cooldown = 0; give(s, victim); s.active = 0; s.phase = 'play';
    by.pos = v(38, 63.5); by.face = v(0, 1); by.lunge = 0.2; by.slide = true; by.cooldown = 0; by.stun = 0;
    step(s, noControls(), 1 / 60);
    expect(victim.down).toBeGreaterThan(0.5);
    run(s, 1.2);
    expect(victim.down).toBeLessThanOrEqual(0);
  });
});

describe('match settings', () => {
  const quiet = { ...rules };
  it('plays a whole match at every team size, with and without a keeper', () => {
    for (const teamSize of [1, 2, 3, 4, 5])
      for (const keeper of [false, true]) {
        const s = createState('expert', seeded(teamSize * 77 + 1), { ...quiet, teamSize, keeper, noKeeper: !keeper, matchSeconds: 90 });
        for (let i = 0; i < 60 * 900 && s.phase !== 'over'; i++) { step(s, noControls(), 1 / 60); secondHalf(s); }
        expect(s.phase).toBe('over');
        expect(s.players.length).toBe(teamSize * 2);
      }
  });
  it('ends on the first goal in golden goal', () => {
    const s = createState('normal', seeded(5), { ...quiet, goalsToWin: 1 });
    for (let i = 0; i < 60 * 900 && s.phase !== 'over'; i++) { step(s, noControls(), 1 / 60); secondHalf(s); }
    expect(s.score[0] + s.score[1]).toBe(1);
  });
  const lunge = (patch: Partial<typeof rules>, y: number) => {
    const s = createState('normal', seeded(), { ...quiet, ...patch }); run(s, 4);
    const victim = s.players[0], by = s.players[s.rules.teamSize];
    s.players.forEach((o, i) => { if (o !== victim && o !== by) o.pos = v(70, 20 + i * 12); });
    victim.pos = v(38, y); victim.face = v(0, -1); give(s, victim); s.active = 0;
    by.pos = v(38, y + 6); by.face = v(0, -1); by.lunge = 0.2; by.think = 9; by.aiMove = v(0, -1); by.cooldown = 0;
    step(s, noControls(), 1 / 60);
    return s;
  };
  it('gives a 15 foot penalty for a foul close to goal, only when that rule is on', () => {
    const near = goalY(1) + 18;
    const s = lunge({ penalty: 15.2 }, near);
    expect([s.phase, s.penalty]).toEqual(['foul', true]);
    expect(dist(s.ball.pos, v(38, goalY(1)))).toBeCloseTo(15.2);
    run(s, 2.1);
    expect(dist(s.players[0].pos, v(38, goalY(1)))).toBeLessThan(18);
    expect(lunge({ penalty: 0 }, near).penalty).toBe(false);
    expect(lunge({ fouls: false }, near).phase).toBe('play');
  });
  it('does not call a gutter ball while you dribble along the kerb', () => {
    const s = playing();
    const me = s.players[0];
    give(s, me); s.active = 0; me.pos = v(3.2, 75); me.face = v(-1, 0);
    for (const o of s.players) if (o.team === 1) { o.pos = v(70, 10 + o.slot * 8); o.think = 9; }
    step(s, noControls(), 1 / 60);
    expect(s.phase).toBe('play');
  });
  it('dribbles with touches that run further at a sprint, and can lose the ball', () => {
    const reach = (sprint: boolean) => {
      const s = playing(), me = s.players[0];
      me.pos = v(38, 120); me.face = v(0, -1); give(s, me); s.active = 0;
      for (const o of s.players) if (o !== me) { o.pos = v(70, 10 + o.slot * 8); o.think = 99; o.aiMove = v(); }
      let far = 0, near = 99;
      for (let i = 0; i < 90; i++) { step(s, { ...noControls(), move: v(0, -1), sprint }, 1 / 60); const d = dist(me.pos, s.ball.pos); far = Math.max(far, d); if (i > 20) near = Math.min(near, d); }
      expect(s.ball.owner).toBe(me);
      return [far, near];
    };
    const [jog, jogNear] = reach(false), [fast] = reach(true);
    expect(jog - jogNear).toBeGreaterThan(0.4); // the ball goes out and is caught up
    expect(fast).toBeGreaterThan(jog);
    expect(jog).toBeLessThan(1.65);
    expect(fast).toBeLessThan(1.9);
    const s = playing(), me = s.players[0];
    give(s, me); s.ball.pos = v(me.pos.x + 20, me.pos.y);
    step(s, noControls(), 1 / 60);
    expect(s.ball.owner).not.toBe(me);
  });
  it('rolls a soft ball back off the kerb and lets a hard one into the gutter', () => {
    for (const [speed, phase] of [[-20, 'play'], [-60, 'gutter']] as const) {
      const s = playing();
      s.ball.owner = null; s.ball.pos = v(2, 75); s.ball.vel = v(speed, 0);
      for (const p of s.players) p.cooldown = 1;
      step(s, noControls(), 1 / 30);
      expect(s.phase).toBe(phase);
    }
  });
  it('gives a goal kick when the attackers put it wide of the goal, and play goes on if the defenders did', () => {
    const y = goalY(1);
    const wide = (lastTouch: 0 | 1, goalKick = true) => {
      const s = createState('normal', seeded(), { ...quiet, goalKick }); run(s, 4);
      for (const p of s.players) { p.cooldown = 1; p.pos = v(10, 100 + p.slot * 8); p.think = 9; }
      s.ball.owner = null; s.ball.lastTouch = lastTouch; s.ball.pos = v(60, y + 0.5); s.ball.vel = v(0, -40);
      step(s, noControls(), 1 / 30);
      return s;
    };
    const s = wide(0);
    expect([s.phase, s.kickoff]).toEqual(['goalkick', 1]);
    run(s, 1.3);
    expect(s.phase).toBe('play');
    const owner = (s.ball as { owner: { team: number; pos: { y: number } } | null }).owner!;
    expect(owner.team).toBe(1);
    for (const p of s.players) if (p.team === 0) expect(p.pos.y - owner.pos.y).toBeGreaterThan(20);
    expect(wide(1).phase).toBe('play');
    expect(wide(0, false).phase).toBe('play');
  });
  it('counts a wide shot only when the goal is set wide', () => {
    const y = goalY(1);
    expect(crossedGoal(v(44, y + 2), v(44, y - 2), 1, 9)).toBe(true);
    expect(crossedGoal(v(44, y + 2), v(44, y - 2), 1, 4.5)).toBe(false);
  });
});

/** A lone runner: everyone else is off the pitch and on the floor. */
const alone = (s: State, keep: number[]) => s.players.forEach((q, i) => { if (!keep.includes(i)) { q.pos = v(-500 - i * 20, -500); q.down = 99; } });

describe('keeping the ball', () => {
  for (const hz of [60, 30])
    for (const sprint of [true, false])
      for (const who of [0, 1, 2])
        it(`never leaves it behind: player ${who}, ${sprint ? 'sprinting' : 'jogging'} and turning at ${hz} steps a second`, () => {
          for (let k = 0; k < 40; k++) {
            const r = seeded(k * 31 + 7), s = playing();
            const p = s.players[who];
            alone(s, [who]); p.pos = v(FIELD.w / 2, FIELD.h / 2); p.down = 0; give(s, p); s.active = who;
            let a = r() * 6.28, next = 0.4;
            for (let t = 0; t < 4; t += 1 / hz) {
              if (t > next) { a += (r() < 0.5 ? -1 : 1) * (1 + r() * 2); next += 0.4; }
              if (p.pos.x < 18) a = 0; if (p.pos.x > FIELD.w - 18) a = Math.PI; if (p.pos.y < 30) a = Math.PI / 2; if (p.pos.y > FIELD.h - 30) a = -Math.PI / 2;
              step(s, { ...noControls(), move: v(Math.cos(a), Math.sin(a)), sprint }, 1 / hz);
              alone(s, [who]);
              expect(s.ball.owner).toBe(p);
            }
          }
        });
  it('takes in a loose ball it runs close past', () => {
    const s = playing(), me = s.players[0];
    alone(s, [0]); me.pos = v(38, 100); me.down = 0; me.cooldown = 0; s.active = 0;
    Object.assign(s.ball, { owner: null, pos: v(45, 86), vel: v(), z: 0, vz: 0 });
    for (let i = 0; i < 60 && !s.ball.owner; i++) { step(s, { ...noControls(), move: v(0, -1) }, 1 / 60); alone(s, [0]); }
    expect(s.ball.owner).toBe(me);
  });
});

describe('tackling', () => {
  /** A carrier facing down the pitch and a tackler `gap` in front of them. */
  const facing = (gap: number, hz = 60) => {
    const s = playing(), me = s.players[0], them = s.players[s.rules.teamSize];
    alone(s, [0, s.rules.teamSize]);
    Object.assign(them, { pos: v(38, 70), down: 0, stun: 0, cooldown: 0, think: 99, aiMove: v() }); them.face = v(0, 1); give(s, them);
    Object.assign(me, { pos: v(38, 70 + gap), down: 0, stun: 0, cooldown: 0 }); me.face = v(0.3, -0.95); s.active = 0;
    const seen: string[] = [];
    const go = (seconds: number, press = false) => {
      for (let i = 0; i < seconds * hz; i++) { step(s, { ...noControls(), tackle: press && i === 0 }, 1 / hz); seen.push(...s.events); them.think = 99; }
    };
    return { s, me, them, go, seen };
  };
  for (const hz of [60, 30]) {
    it(`pokes the ball away from close and runs on to it, at ${hz} steps a second`, () => {
      const { s, me, go, seen } = facing(9, hz);
      go(1 / hz, true);
      expect([me.lunge > 0, me.slide]).toEqual([true, false]);
      go(0.45);
      expect(seen).toContain('tackle');
      expect(s.ball.owner).toBe(me);
    });
    it(`slides in from further out, turned at the ball, at ${hz} steps a second`, () => {
      const { me, go, seen } = facing(17, hz);
      go(1 / hz, true);
      expect(me.slide).toBe(true);
      expect(me.face.y).toBeLessThan(-0.99);
      go(0.4);
      expect(seen).toContain('tackle');
    });
  }
  it('knocks the ball loose first, not straight to the tackler', () => {
    const { s, go, seen } = facing(9);
    go(1 / 60, true);
    while (!seen.includes('tackle')) go(1 / 60);
    expect(s.ball.owner).toBeNull();
  });
  it('gets back into stride soon after a miss, and remembers a press made meanwhile', () => {
    const s = playing(), me = s.players[0];
    alone(s, [0]); Object.assign(me, { pos: v(38, 100), down: 0 }); s.active = 0;
    Object.assign(s.ball, { owner: null, pos: v(70, 20), vel: v() });
    const go = (steps: number, press = false) => { for (let i = 0; i < steps; i++) { step(s, { ...noControls(), tackle: press && i === 0 }, 1 / 60); alone(s, [0]); s.active = 0; } };
    alone(s, [0]);
    go(1, true);
    expect(me.slide).toBe(true);
    go(27);
    expect(me.rise).toBeGreaterThan(0);
    go(8, true); // pressed while still rising: kept, and done as soon as they are up
    expect(me.lunge).toBeGreaterThan(0);
  });
  it('is still a foul through the back', () => {
    const { s, me, them, go } = facing(8);
    them.face = v(0, -1); give(s, them); me.face = v(0, -1);
    go(0.3, true);
    expect(s.phase).toBe('foul');
  });
});

describe('holding Pass', () => {
  const speed = (power: number, loft = false, through = false) => {
    const s = createState('normal', () => 0.5);
    for (let i = 0; i < 200 && s.phase !== 'play'; i++) step(s, noControls(), 1 / 60);
    const me = s.players[s.active];
    s.ball.owner = me; s.ball.pos = { ...me.pos }; s.ball.vel = { x: 0, y: 0 }; s.swing = null;
    step(s, { ...noControls(), pass: !through, through, loft, power }, 1 / 60);
    for (let i = 0; i < 60 && s.ball.owner; i++) step(s, noControls(), 1 / 60);
    return { pace: Math.hypot(s.ball.vel.x, s.ball.vel.y), height: s.ball.vz };
  };

  it('drives it harder the longer it is held, and leaves a tap as it was', () => {
    for (const through of [false, true]) {
      expect(speed(0.2, false, through).pace).toBeCloseTo(speed(0, false, through).pace, 5);
      expect(speed(0.5, false, through).pace).toBeGreaterThan(speed(0.2, false, through).pace * 1.08);
      expect(speed(0.75, false, through).pace).toBeGreaterThan(speed(0.5, false, through).pace * 1.08);
    }
  });

  it('lofts from the mark at the top of the meter', () => {
    expect(speed(LOFT_AT, true).height).toBeGreaterThan(12);
    expect(speed(0.6).height).toBeLessThan(10); // long ground passes already skip a little
  });
});

describe('half-time and substitutions', () => {
  it('stops at half the time, then the other side kicks off with rested legs', () => {
    const s = playing();
    s.time = s.rules.matchSeconds / 2 + 0.01;
    for (const p of s.players) p.energy = 0.4;
    run(s, 0.1);
    expect(s.phase).toBe('half');
    const left = s.time;
    run(s, 2);
    expect(s.time).toBe(left);
    secondHalf(s);
    expect(s.half).toBe(2);
    expect(s.kickoff).toBe(1);
    expect(s.players[0]!.energy).toBeGreaterThan(0.7);
    run(s, 10);
    expect(s.phase).not.toBe('half');
  });
  it('waits for play to stop before a man comes on', () => {
    const s = playing();
    const on = bench(s, 0)[0]!;
    expect(substitute(s, 0, 1, on)).toBe(true);
    expect(s.players[1]!.who).toBe(1);
    expect(bench(s, 0)).not.toContain(on);
    s.time = s.rules.matchSeconds / 2 + 0.01;
    run(s, 0.1);
    secondHalf(s);
    expect(s.players[1]!.who).toBe(on);
    expect(ratings(s.players[1]!).name).toBe('Farbeng');
  });
  it('will not bring on a man already playing, and five a side leaves one on the bench', () => {
    const s = playing();
    expect(substitute(s, 0, 0, 1)).toBe(false);
    expect(bench(createState('normal', seeded(), { ...rules, teamSize: 5 }), 0)).toEqual([5]);
  });
});

describe('other kinds of pole', () => {
  const shot = (poles: number, x: number, z: number) => {
    const s = createState('normal', seeded(), { ...rules, poles });
    run(s, 4);
    for (const p of s.players) p.pos = { x: 5, y: 75 }; // everyone well out of the way
    s.ball.owner = null; s.ball.pos = { x, y: goalY(1) + 6 }; s.ball.vel = { x: 0, y: -60 }; s.ball.z = z; s.ball.vz = 0; s.ball.spin = 0;
    run(s, 0.5);
    return s;
  };
  it('scores between two stones as between pipes, and lets the ball run on', () => {
    for (const poles of [0, 1, 2, 3, 4]) expect(shot(poles, FIELD.w / 2, 0).score[0]).toBe(1);
    expect(shot(2, FIELD.w / 2, 0).ball.pos.y).toBeLessThan(goalY(1) - 3.8);
  });
  it('has no bar or net to hit', () => {
    const wide = shot(2, FIELD.w / 2 + 12, 0);
    expect(wide.score[0]).toBe(0);
  });
});

describe('two on one phone', () => {
  it('lets the right-hand player drive their own man', () => {
    const s = createState('normal', seeded(), rules);
    invite(s);
    run(s, 4);
    const him = () => s.players[s.friend!.active]!;
    expect(him().team).toBe(1);
    const before = { ...him().pos }, who = s.friend!.active;
    s.friend!.swapLock = 9;
    for (let i = 0; i < 30; i++) step(s, noControls(), 1 / 60, { ...noControls(), move: v(1, 0) });
    expect(s.players[who]!.pos.x).toBeGreaterThan(before.x);
  });
});
