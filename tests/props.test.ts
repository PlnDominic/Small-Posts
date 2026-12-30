import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { props } from '../src/web/three/props';
import { cells, brokenPot } from '../src/web/three/shatter';
import { FIELD } from '../src/game/sim';

const HX = (FIELD.w / 2) * 0.3, HZ = (FIELD.h / 2) * 0.3;

/** A ball driven along z into the end of the pitch beside the pots, at `speed` metres a second. */
function drive(p: ReturnType<typeof props>, speed: number, x = -4.9) {
  const ball = new THREE.Vector3(x, 0.4, HZ - 5);
  for (let i = 0; i < 90; i++) {
    ball.z = Math.min(HZ - 0.15, ball.z + speed / 60);
    p.update(ball, 1 / 60);
  }
  for (let i = 0; i < 600; i++) p.update(ball, 1 / 60);
}
const loose = (scene: THREE.Scene) => scene.getObjectByName('props')!.children.filter((o) => o.visible);

describe('the loose things round the pitch', () => {
  it('cuts Voronoi cells that fill the whole rectangle', () => {
    let seed = 5; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const area = cells(Array.from({ length: 20 }, () => [rand() * 3, rand() * 2] as [number, number]), 0, 0, 3, 2)
      .reduce((sum, p) => sum + Math.abs(p.reduce((a, [x, y], i) => a + x * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * y, 0)) / 2, 0);
    expect(area).toBeCloseTo(6, 6);
    expect(brokenPot(rand).length).toBeGreaterThan(8);
  });

  it('a soft ball shoves but does not break; a hard one breaks', () => {
    const scene = new THREE.Scene(), p = props(scene);
    drive(p, 5);
    expect(loose(scene).filter((o) => o.userData.shard)).toHaveLength(0);
    p.reset(); drive(p, 18);
    expect(loose(scene).filter((o) => o.userData.shard).length).toBeGreaterThan(8);
  });

  it('nothing comes to rest on the pitch, and a new match stands everything up again', () => {
    const scene = new THREE.Scene(), p = props(scene);
    const before = loose(scene).map((o) => o.position.clone());
    for (const x of [-7.4, -4.9, 2.9, 3.8, 5.6]) { drive(p, 25, x); }
    for (const o of loose(scene)) expect(Math.abs(o.position.x) < HX && Math.abs(o.position.z) < HZ).toBe(false);
    expect(p.count().awake).toBe(0);
    p.reset();
    loose(scene).forEach((o, i) => expect(o.position.distanceTo(before[i])).toBeLessThan(1e-6));
  });
});
