import { describe, expect, it } from 'vitest';
import { createState, step, give, noControls, goalY, FIELD, crossedGoal } from '../src/game/sim';
import { rules } from '../src/game/rules';
import { v, sub, norm, rotate } from '../src/game/vec';

const match = (assist: boolean) => {
  const s = createState('small', () => 0.5, { ...rules, assist });
  s.phase = 'play';
  for (const p of s.players) { p.pos = p.team === 0 ? v(10 + p.slot * 26, 100) : v(10 + p.slot * 26, 140); p.vel = v(); p.cooldown = 0; }
  return s;
};

describe('assisted play', () => {
  it('finds your man with a pass pointed roughly at him', () => {
    const s = match(true), me = s.players[0]!, mate = s.players[1]!;
    s.active = 0; give(s, me);
    let c = { ...noControls(), pass: true, power: 0.2, move: rotate(norm(sub(mate.pos, me.pos)), 0.5) };
    for (let i = 0; i < 180 && s.ball.owner?.slot !== 1; i++) { step(s, c, 1 / 60); c = { ...noControls(), power: 0 }; }
    expect(s.ball.owner).toBe(mate);
    expect(s.players[s.active]).toBe(mate);
  });
  it('puts a tapped shot between the posts, even when you point wide', () => {
    for (const [assist, scores] of [[true, true], [false, false]] as const) {
      const s = match(assist), me = s.players[0]!;
      for (const p of s.players) if (p !== me) p.pos = v(6 + p.slot * 4, 70 + p.team * 10);
      me.pos = v(FIELD.w / 2 + 6, goalY(1) + 40); me.face = v(0, -1); s.active = 0; give(s, me);
      let c = { ...noControls(), shoot: 0.2 as number | null, move: rotate(v(0, -1), 0.5) }, in_ = false;
      for (let i = 0; i < 180 && !in_; i++) {
        const before = { ...s.ball.pos };
        step(s, c, 1 / 60); c = { ...noControls(), shoot: null as number | null };
        in_ = s.score[0] > 0 || crossedGoal(before, s.ball.pos, 1, s.rules.goalHalf, s.ball.z);
      }
      expect(in_).toBe(scores);
    }
  });
});
