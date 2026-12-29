// A high-dynamic-range evening sky, computed in code: the sun is many times brighter than
// white, so reflections and bounce light behave as they would with a photographed HDRI.
import * as THREE from 'three';

/** Smooth value noise, a few octaves: used for clouds and the ground. */
export function fbm(x: number, y: number): number {
  const hash = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
  let sum = 0, amp = 0.5;
  for (let o = 0; o < 4; o++) {
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    sum += amp * ((hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v);
    x *= 2.03; y *= 2.03; amp *= 0.5;
  }
  return sum;
}

export function hdrSky(sunDir: THREE.Vector3): THREE.DataTexture {
  const W = 256, H = 128, data = new Uint16Array(W * H * 4), half = THREE.DataUtils.toHalfFloat;
  const sun = sunDir.clone().normalize(), d = new THREE.Vector3(), c = new THREE.Color();
  const zenith = new THREE.Color('#6f93c9'), horizon = new THREE.Color('#f6c98d'), ground = new THREE.Color('#8a5230'), cloud = new THREE.Color('#fff1da');
  for (let y = 0; y < H; y++) {
    const lat = (y / (H - 1) - 0.5) * Math.PI;
    for (let x = 0; x < W; x++) {
      const lon = (x / W - 0.5) * Math.PI * 2;
      d.set(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon));
      if (d.y >= 0) {
        c.copy(horizon).lerp(zenith, Math.pow(d.y, 0.55));
        const cover = fbm((d.x / (d.y + 0.25)) * 2.2, (d.z / (d.y + 0.25)) * 2.2);
        c.lerp(cloud, THREE.MathUtils.smoothstep(cover, 0.5, 0.8) * 0.75);
      } else c.copy(ground).lerp(horizon, Math.max(0, 1 + d.y * 6));
      const a = Math.max(0, d.dot(sun));
      const glow = Math.pow(a, 900) * 30 + Math.pow(a, 12) * 0.7;
      data.set([half(c.r + glow), half(c.g + glow * 0.78), half(c.b + glow * 0.5), half(1)], (y * W + x) * 4);
    }
  }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType); // half floats filter on every phone
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
