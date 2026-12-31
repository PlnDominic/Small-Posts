import { describe, it, expect } from 'vitest';
import { newStay, stayStep, launch, YARD } from '../src/game/stay';
import { newCorners, cornersStep, CORNER_GOALS, LIVES } from '../src/game/corners';
import { noControls } from '../src/game/sim';
import { v, add, mul, dist } from '../src/game/vec';

let seed = 5;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const name = (p: { team: number; slot: number }) => `P${p.team}${p.slot}`;
const DT = 1 / 60;

describe('stay for you', () => {
  it('passes the throwing to the one hit, once the rebound is caught', () => {
    const [g, s] = newStay('small', rand, name);
    const you = s.players[0]!, them = s.players[1]!;
    you.pos = v(36, 80); them.pos = v(36, 70);
    launch(g, s, 1, 0.5); g.tries = -1;
    for (let i = 0; i < 400 && g.stage !== 'hold'; i++) {
      const c = noControls();
      if (g.stage === 'rebound') { c.tackle = true; c.move = { x: Math.sign(s.ball.pos.x - you.pos.x), y: Math.sign(s.ball.pos.y - you.pos.y) }; }
      stayStep(g, s, c, DT);
    }
    expect(g.thrower).toBe(1);
    expect(g.hits).toBe(1);
  });
  it('keeps the same thrower when the rebound drops', () => {
    const [g, s] = newStay('small', rand, name);
    s.players[0]!.pos = v(36, 80); s.players[1]!.pos = v(36, 60);
    launch(g, s, 1, 0.5); g.tries = -1;
    let loose = false;
    for (let i = 0; i < 400 && !loose; i++) { stayStep(g, s, noControls(), DT); loose = g.stage === 'loose'; }
    expect(loose).toBe(true);
    expect(g.thrower).toBe(0);
  });
  it('keeps everyone else still until the ball is thrown', () => {
    const [g, s] = newStay('normal', rand, name);
    g.thrower = 1; // not you
    const before = s.players.map((p) => ({ ...p.pos }));
    for (let i = 0; i < 30; i++) { const c = noControls(); c.move = { x: 1, y: 1 }; stayStep(g, s, c, DT); }
    expect(g.stage).toBe('hold');
    s.players.forEach((p, i) => { if (i !== 1) expect(p.pos).toEqual(before[i]); });
  });
  it('lets the kick send the ball away, or hands the throw to whoever missed', () => {
    for (const makes of [true, false]) {
      const [g, s] = newStay('normal', rand, name);
      s.players[0]!.pos = v(36, 90); s.players[1]!.pos = v(36, 66);
      launch(g, s, 1, 0.5); g.tries = 1; g.makes = makes;
      for (let i = 0; i < 200 && g.stage === 'flight'; i++) stayStep(g, s, noControls(), DT);
      expect(g.stage).toBe('loose');
      expect(g.thrower).toBe(makes ? 0 : 1);
    }
  });
  it('makes you the next thrower when you kick at the air', () => {
    const [g, s] = newStay('normal', rand, name);
    s.players[0]!.pos = v(12, 120); s.players[1]!.pos = v(36, 60);
    g.thrower = 2; s.players[2]!.pos = v(36, 40);
    launch(g, s, 1, 0.5); g.tries = -1;
    const c = noControls(); c.tackle = true;
    stayStep(g, s, c, DT);
    for (let i = 0; i < 40 && g.thrower !== 0; i++) stayStep(g, s, noControls(), DT);
    expect(g.thrower === 0 || g.stage === 'rebound').toBe(true);
  });
  it('runs for minutes on its own, all inside the neighbourhood', () => {
    const [g, s] = newStay('normal', rand, name);
    let changes = 0, was = g.thrower;
    for (let i = 0; i < 60 * 180; i++) {
      // you just go after the ball and throw whenever it is yours
      const c = noControls(), me = s.players[0]!;
      c.move = { x: (s.ball.pos.x - me.pos.x) / 20, y: (s.ball.pos.y - me.pos.y) / 20 };
      if (g.thrower === 0 && i % 90 === 0) { c.shoot = 0.5; c.tackle = true; }
      if (g.stage === 'rebound') c.tackle = true;
      stayStep(g, s, c, DT);
      if (g.thrower !== was) { changes++; was = g.thrower; }
      for (const p of [...s.players.map((p) => p.pos), s.ball.pos]) {
        expect(Number.isFinite(p.x + p.y)).toBe(true);
        expect(p.x >= YARD.x0 - 1.5 && p.x <= YARD.x1 + 1.5 && p.y >= YARD.y0 - 1.5 && p.y <= YARD.y1 + 1.5).toBe(true);
      }
    }
    expect(changes).toBeGreaterThan(5);
  });
});

describe('four corners', () => {
  it('takes a life for a goal and ends with the last one standing', () => {
    const [g, s] = newCorners('normal', rand, name);
    const shootInto = (k: number) => {
      while (g.pause > 0 && !g.done) cornersStep(g, s, noControls(), DT);
      s.players.forEach((p, i) => { p.pos = add(CORNER_GOALS[i]!.at, v(20, 3)); p.cooldown = 9; });
      const goal = CORNER_GOALS[k]!;
      Object.assign(s.ball, { owner: null, pos: add(goal.at, mul(goal.in, 4)), vel: mul(goal.in, -40), z: 0, vz: 0 });
      for (let i = 0; i < 60 && g.pause <= 0; i++) cornersStep(g, s, noControls(), DT);
    };
    shootInto(1);
    expect(g.lives).toEqual([LIVES, LIVES - 1, LIVES, LIVES]);
    for (const k of [1, 1, 2, 2, 2, 3, 3, 3]) shootInto(k);
    expect(g.winner).toBe(0);
    for (let i = 0; i < 200; i++) cornersStep(g, s, noControls(), DT);
    expect(g.done).toBe(true);
  });
  it('plays to a finish between computer players', () => {
    for (let game = 0; game < 3; game++) {
      const [g, s] = newCorners('normal', rand, name);
      s.active = 0;
      for (let i = 0; i < 60 * 1200 && !g.done; i++) {
        const c = noControls(), me = s.players[0]!;
        // you: guard your goal, clear the ball when you have it
        const stand = add(CORNER_GOALS[0]!.at, mul(CORNER_GOALS[0]!.in, 6));
        const to = dist(s.ball.pos, CORNER_GOALS[0]!.at) < 30 ? s.ball.pos : stand;
        c.move = { x: (to.x - me.pos.x) / 6, y: (to.y - me.pos.y) / 6 };
        if (s.ball.owner === me) c.shoot = 0.5;
        cornersStep(g, s, c, DT);
        expect(Number.isFinite(s.ball.pos.x + s.ball.pos.y)).toBe(true);
      }
      if (!g.done) console.log("STUCK", game, g.lives, JSON.stringify([s.ball.pos, s.ball.owner?.team, s.ball.owner?.slot, s.players.map(p=>[Math.round(p.pos.x),Math.round(p.pos.y)])]));
      expect(g.done).toBe(true);
    }
  });
});
