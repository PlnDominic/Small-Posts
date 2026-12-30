import { describe, it, expect } from 'vitest';
import { createState, step, noControls, goalY, FIELD, type Controls, type State } from '../src/game/sim';
import { DRILLS, SHOTS, drill, newPractice, prepare, check, type Drill, type Practice } from '../src/game/practice';
import { rules } from '../src/game/rules';
import { v, sub, norm } from '../src/game/vec';

const seeded = (seed = 9) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const make = (id: Drill) => {
  const d = drill(id);
  return createState('normal', seeded(), { ...rules, teamSize: d.size, away: d.away, goalsToWin: 999, halfTime: false, fouls: false, goalKick: false, gutter: false });
};
function play(id: Drill, seconds: number, act: (c: Controls, s: State, pr: Practice, i: number) => void) {
  const s = make(id), pr = newPractice(id);
  for (let i = 0; i < 60 * seconds && !pr.done; i++) {
    prepare(pr, s, 1 / 60);
    const c = noControls();
    act(c, s, pr, i);
    step(s, c, 1 / 60);
    check(pr, s, 1 / 60);
    for (const p of s.players) expect(Number.isFinite(p.pos.x + p.pos.y)).toBe(true);
  }
  return { s, pr };
}

describe('practice', () => {
  it('has the right people on the pitch for each drill', () => {
    for (const d of DRILLS) expect(make(d.id).players.length).toBe(d.size + d.away);
  });
  it('counts eight shots and ends', () => {
    const { pr } = play('shots', 120, (c, s, _, i) => {
      if (s.ball.owner === s.players[s.active] && i % 40 === 0) { c.shoot = 0.55; c.move = norm(sub(v(FIELD.w / 2, goalY(1)), s.players[s.active]!.pos)); }
    });
    expect(pr.done).toBe(true);
    expect(pr.shot).toBe(SHOTS);
    expect(pr.score).toBeGreaterThan(2);
  });
  it('counts no shot that is never taken', () => {
    const { pr } = play('shots', 10, () => {});
    expect(pr.shot).toBe(0);
  });
  it('counts passes until the time is up', () => {
    const { pr } = play('passes', 60, (c, s, _, i) => { if (s.ball.owner === s.players[s.active] && i % 45 === 0) c.pass = true; });
    expect(pr.done).toBe(true);
    expect(pr.score).toBeGreaterThan(5);
  });
  it('ends the dribbling challenge on time', () => {
    const { pr } = play('dribble', 90, (c) => { c.move = v(0, Math.sign(goalY(1) - FIELD.h / 2)); });
    expect(pr.done).toBe(true);
  });
  it('lets free play run on, scoring or not', () => {
    const { pr, s } = play('free', 40, (c, s, _, i) => { if (i % 90 === 0 && s.ball.owner === s.players[s.active]) c.shoot = 0.5; });
    expect(pr.done).toBe(false);
    expect(s.phase).not.toBe('over');
  });
});
