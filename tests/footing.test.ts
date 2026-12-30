import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { person, pose } from '../src/web/three/people';
import { footing } from '../src/web/three/footing';

it('stabilises a loaded boot without stretching the shin and releases on a jump', () => {
  const p = person({ shirt: '#fff', shorts: '#333', skin: '#75442a', number: 7 });
  const plant = footing(), foot = p.bones.footR;
  const rest = foot.position.clone();
  pose(p, { speed: 0 });
  plant(p, 1, true, null);
  const start = foot.getWorldPosition(new Vector3());
  p.root.position.x += .04;
  pose(p, { speed: 0 });
  plant(p, 1, true, null);
  expect(Math.abs(foot.getWorldPosition(new Vector3()).x - start.x)).toBeLessThan(.015);
  expect(foot.position.equals(rest)).toBe(true);
  p.root.position.y = .5;
  pose(p, { speed: 0 });
  plant(p, 1, false, null);
  expect(foot.getWorldPosition(new Vector3()).y).toBeGreaterThan(.5);
});

it('brings the toe closer to a reachable ball', () => {
  const p = person({ shirt: '#fff', shorts: '#333', skin: '#75442a', number: 7 });
  pose(p, { speed: 0 });
  const toe = () => p.bones.footR.localToWorld(new Vector3(0, -.095, .17));
  const ball = toe().add(new Vector3(0, .115, .21));
  const before = toe().distanceTo(ball);
  footing()(p, 1, true, ball);
  expect(toe().distanceTo(ball)).toBeLessThan(before - .014);
});

import { ballReturn } from '../src/web/three/returnBall';
import { createState } from '../src/game/sim';
import { wx, wz } from '../src/web/three/kit';

it('returns a gutter ball visually and restores the fan on a quick restart', () => {
  const s = createState(), retrieve = ballReturn();
  const fan = person({ shirt: '#fff', shorts: '#222', skin: '#75442a', far: true });
  const home = fan.root.position.set(wx(-7), 0, wz(25)).clone();
  s.phase = 'gutter'; s.timer = .2; s.kickoff = 1;
  s.ball.pos = { x: -3, y: 26 };
  const displayed = new Vector3(wx(-3), .13, wz(26));
  expect(retrieve.update([fan], s, displayed, .016)).toBe(fan);
  expect(displayed.x).toBeGreaterThan(wx(-3));
  expect(displayed.y).toBeGreaterThan(.13);
  expect(s.ball.pos.x).toBe(-3);
  expect(fan.root.position.distanceTo(home)).toBeGreaterThan(.1);
  s.phase = 'play';
  for (let i = 0; i < 60; i++) retrieve.update([fan], s, displayed, 1/60);
  expect(fan.root.position.equals(home)).toBe(true);
});
