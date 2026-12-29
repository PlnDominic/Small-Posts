import { it, expect } from 'vitest';
import * as THREE from 'three';
import { buildScene } from '../src/web/three/render3d';
import { person } from '../src/web/three/people';
import { sideOn } from '../src/web/three/sideOn';
import { wz } from '../src/web/three/kit';
import { createState } from '../src/game/sim';

it('keeps its lights after the scenery is baked', () => {
  // no canvas in tests: textures fall back to flat colours
  (globalThis as { document?: unknown }).document = { createElement: () => ({ getContext: () => null }) };
  const lights = buildScene(3, false).scene.children.filter((o) => o instanceof THREE.Light);
  expect(lights.length).toBe(2);
});

it('builds every body shape with full skin weights', () => {
  for (const shape of ['player', 'elder', 'woman'] as const)
    for (const far of [false, true]) {
      const mesh = person({ shirt: '#000', shorts: '#000', skin: '#000', shape, far }).root.children[0] as THREE.SkinnedMesh;
      const w = mesh.geometry.attributes.skinWeight;
      for (let i = 0; i < w.count; i++) expect(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i)).toBeCloseTo(1, 1);
      const index = mesh.geometry.index!;
      for (let i = 0; i < index.count; i++) expect(index.getX(i)).toBeLessThan(w.count);
    }
});

it('maps the stick to the side-on camera', () => {
  const world = buildScene(3, false);
  world.setAspect(1.8);
  world.update(createState(), 0.016, true);
  world.camera.updateMatrixWorld(true);
  const screen = (y: number) => new THREE.Vector3(0, 0, wz(y)).project(world.camera).x;
  // your side attacks toward y = 0, which must be to the right on screen
  expect(screen(40)).toBeGreaterThan(screen(110));
  expect(sideOn({ x: 1, y: 0 }).y).toBe(-1); // stick right runs that way
  expect(sideOn({ x: 0, y: -1 }).x).toBe(-1); // stick up goes to the far side
});
