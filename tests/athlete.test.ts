// The full figure everyone plays as (src/web/three/athlete.ts), checked without a screen.
import { afterAll, beforeAll, expect, it } from 'vitest';
import type * as THREE from 'three';
import figure from '../src/web/three/athlete/figure.json';
import { useAthlete } from '../src/web/three/athlete';
import { person } from '../src/web/three/people';
import { FACES } from '../src/web/three/look';

const kit = { shirt: '#1668d8', shorts: '#14213d', skin: '#63391f', number: 10 };
const body = (p: ReturnType<typeof person>) => p.root.children[0] as THREE.SkinnedMesh;
beforeAll(() => useAthlete(figure, null));
afterAll(() => useAthlete(null, null));

it('every face builds, each with its own head on the same body', () => {
  const shapes = FACES.map((_, face) => Array.from(body(person({ ...kit, face })).geometry.getAttribute('position').array));
  for (let i = 1; i < shapes.length; i++) expect(shapes[i]).not.toEqual(shapes[0]);
});

it('weights add to one, so that no edge frays when the figure bends', () => {
  const w = body(person(kit)).geometry.getAttribute('skinWeight');
  for (let i = 0; i < w.count; i++) expect(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i)).toBeCloseTo(1, 5);
});

it('plays with far fewer triangles than it is seen close with', () => {
  const p = person(kit), g = body(p).geometry, swap = p.root.userData.swap as (close: boolean) => void;
  swap(true);
  const near = g.index!.count;
  swap(false);
  expect(g.index!.count).toBeLessThan(near / 3);
});

it('spectators keep the light figure', () => {
  expect(person({ ...kit, far: true }).root.userData.swap).toBeUndefined();
});
