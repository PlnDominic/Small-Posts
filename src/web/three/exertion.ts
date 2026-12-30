import * as THREE from 'three';
import type { Person } from './people';

// Each mesh has its own colour buffer. Keep the dry colours and isolate the
// shared roughness buffer only when the first sweat patches appear.
export function exertion(p: Person) {
  const body = p.root.children[0] as THREE.SkinnedMesh;
  const g = body.geometry, regions: Uint8Array = p.root.userData.region;
  const color = g.getAttribute('color'), dry = color.clone();
  const surface = g.getAttribute('bodyKind'), at = g.getAttribute('position');
  let level = 0;
  function soak(amount: number) {
    const step = Math.round(amount * 16);
    if (step === level) return;
    level = step;
    if (g.getAttribute('bodyKind') === surface) g.setAttribute('bodyKind', surface.clone());
    const wet = g.getAttribute('bodyKind'), t = step / 16;
    regions.forEach((r, i) => {
      if (r === 0) wet.setX(i, surface.getX(i) - .26 * t);
      if (r !== 1) return;
      const x = Math.abs(at.getX(i)), y = at.getY(i);
      // Moisture spreads from the spine, sternum and armpits.
      const distance = Math.min(Math.hypot(x, (y - 1.37) * .55), Math.hypot(x - .205, y - 1.34));
      const patch = THREE.MathUtils.smoothstep(t * .33 - distance, 0, .14);
      const shade = 1 - .29 * patch;
      color.setXYZ(i, dry.getX(i) * shade, dry.getY(i) * shade, dry.getZ(i) * shade);
      wet.setX(i, surface.getX(i) - .21 * patch);
    });
    color.needsUpdate = wet.needsUpdate = true;
  }
  return { soak };
}
