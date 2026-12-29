// Dynamic weather: the sky clouds over, a shower passes, the sand darkens and shines.
// It changes the look only, not how the ball runs.
import * as THREE from 'three';

export const WEATHERS = ['Changing', 'Clear', 'Rain'] as const;
export type Weather = (typeof WEATHERS)[number];

/** How hard it is raining, 0 to 1, `t` seconds into a match. */
export function rainAt(weather: Weather, t: number): number {
  if (weather !== 'Changing') return weather === 'Rain' ? 1 : 0;
  const c = t % 80; // dry 20s, building 8s, raining 24s, clearing 10s, dry again
  return Math.max(0, Math.min(1, (c - 20) / 8, (62 - c) / 10));
}

export function rainfall(scene: THREE.Scene, drops: number) {
  const W = 34, H = 16, D = 44;
  const pos = new Float32Array(drops * 6), seed = Array.from({ length: drops * 3 }, (_, i) => Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const material = new THREE.LineBasicMaterial({ color: '#dfeaf5', transparent: true, opacity: 0, depthWrite: false });
  const lines = new THREE.LineSegments(geo, material);
  lines.frustumCulled = false; lines.visible = false; scene.add(lines);
  let t = 0;
  return (dt: number, amount: number, around: THREE.Vector3) => {
    lines.visible = amount > 0.01;
    if (!lines.visible) return;
    t += dt;
    material.opacity = 0.5 * amount;
    geo.setDrawRange(0, Math.floor(drops * amount) * 2);
    for (let i = 0; i < drops; i++) {
      const x = around.x + (seed[i * 3] - 0.5) * W, z = around.z + (seed[i * 3 + 1] - 0.5) * D;
      const y = H - ((seed[i * 3 + 2] * H + t * 17) % H);
      pos.set([x, y, z, x + 0.06, y + 0.55, z], i * 6);
    }
    geo.attributes.position.needsUpdate = true;
  };
}
