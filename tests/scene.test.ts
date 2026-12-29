import { it, expect } from 'vitest';
import * as THREE from 'three';
import { buildScene } from '../src/web/three/render3d';

it('keeps its lights after the scenery is baked', () => {
  // no canvas in tests: textures fall back to flat colours
  (globalThis as { document?: unknown }).document = { createElement: () => ({ getContext: () => null }) };
  const lights = buildScene(3, false).scene.children.filter((o) => o instanceof THREE.Light);
  expect(lights.length).toBe(2);
});
