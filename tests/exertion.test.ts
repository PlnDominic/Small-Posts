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
