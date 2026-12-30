import { describe, it, expect } from 'vitest';
import { createState, step, noControls, type Controls } from '../src/game/sim';
import { STEPS, newLesson, prepare, check, finished } from '../src/game/lesson';
import { rules } from '../src/game/rules';
import { v, sub, norm, dist } from '../src/game/vec';

const seeded = (seed = 5) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

describe('first match lesson', () => {
  for (const size of [2, 3]) it(`can be finished by someone doing what it says, ${size} a side`, () => {
    const s = createState('small', seeded(size), { ...rules, teamSize: size, goalsToWin: 99, fouls: false, goalKick: false, gutter: false });
    s.timer = 0;
    const l = newLesson();
    let held = 0;
    for (let i = 0; i < 60 * 90 && !finished(l); i++) {
      prepare(l, s, 1 / 60);
      const c: Controls = noControls(), id = STEPS[l.at]?.id, me = s.players[s.active];
      const have = s.ball.owner === me;
      if (l.rest <= 0 && s.phase === 'play') {
        held++;
        if (id === 'move') c.move = v(1, 0);
        if (id === 'sprint') { c.move = v(-1, 0); c.sprint = true; }
        if (id === 'pass' && have && held % 30 === 0) c.pass = true;
        if (id === 'lob' && have && held % 30 === 0) { c.pass = true; c.loft = true; c.power = 0.9; }
        if (id === 'shoot' && have && held % 30 === 0) c.shoot = 0.6;
        if (id === 'switch' && held % 30 === 0) c.swap = true;
        if (id === 'tackle' && s.ball.owner?.team === 1) { c.move = norm(sub(s.ball.pos, me.pos)); c.tackle = dist(me.pos, s.ball.pos) < 9; }
      }
      step(s, c, 1 / 60);
      check(l, s, c, 1 / 60);
    }
    expect(l.at).toBe(STEPS.length);
  });
  it('does not move on by itself', () => {
    const s = createState('small', seeded(), { ...rules, goalsToWin: 99 });
    s.timer = 0;
    const l = newLesson();
    for (let i = 0; i < 60 * 10; i++) { prepare(l, s, 1 / 60); step(s, noControls(), 1 / 60); check(l, s, noControls(), 1 / 60); }
    expect(l.at).toBe(0);
    expect(s.score).toEqual([0, 0]);
  });
});
