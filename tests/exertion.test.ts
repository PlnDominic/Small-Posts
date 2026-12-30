import { expect, it } from 'vitest';
import type { SkinnedMesh } from 'three';
import { person } from '../src/web/three/people';
import { exertion } from '../src/web/three/exertion';

it('darkens only the working player’s shirt, adds skin shine and resets dry', () => {
  const look = { shirt: '#fff', shorts: '#333', skin: '#75442a', number: 7 };
  const p = person(look), q = person(look);
  const g = (p.root.children[0] as SkinnedMesh).geometry;
  const other = (q.root.children[0] as SkinnedMesh).geometry;
  const regions: Uint8Array = p.root.userData.region;
  const colors = g.getAttribute('color'), dry = colors.array.slice();
  const effects = exertion(p);
  effects.soak(1);
  const skin = regions.indexOf(0);
  expect(g.getAttribute('bodyKind').getX(skin)).toBeLessThan(other.getAttribute('bodyKind').getX(skin));
  expect(regions.some((r, i) => r === 1 && colors.getX(i) < dry[i*3])).toBe(true);
  expect(regions.some((r, i) => r !== 1 && colors.getX(i) !== dry[i*3])).toBe(false);
  effects.soak(0);
  expect(colors.array.every((v, i) => v === dry[i])).toBe(true);
});

it('ripples the shorts and lets an impact settle', () => {
  const p = person({ shirt: '#fff', shorts: '#333', skin: '#75442a', number: 7 });
  const body = p.root.children[0] as SkinnedMesh;
  const regions: Uint8Array = p.root.userData.region;
  const wave = body.geometry.morphAttributes.position![0];
  expect(regions.some((r, i) => r === 2 && Math.abs(wave.getZ(i)) > .001)).toBe(true);
  const effects = exertion(p), weights = body.morphTargetInfluences!;
  effects.ripple(1/60, 0, 0, true);
  expect(Math.abs(weights[1])).toBeGreaterThan(.1);
  for (let i = 0; i < 100; i++) {
    weights.fill(0);
    effects.ripple(1/60, 0, 0, false);
  }
  expect(Math.hypot(...weights)).toBeLessThan(.001);
});
