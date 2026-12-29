import { it, expect } from 'vitest';
import * as THREE from 'three';
import { buildScene } from '../src/web/three/render3d';
import { person } from '../src/web/three/people';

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
