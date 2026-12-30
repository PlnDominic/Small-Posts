// Surfaces computed pixel by pixel (no image files, so nothing to license). All noise
// tiles without seams.
import * as THREE from 'three';

// integer hashing: much quicker on a phone than the usual sine trick
const hash = (x: number, y: number, s: number) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s + 1, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Value noise that repeats every `period` cells. u, v in 0..1. */
export function noise(u: number, v: number, period: number, seed: number): number {
  const x = u * period, y = v * period, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const wrap = (n: number) => ((n % period) + period) % period;
  const s = fx * fx * (3 - 2 * fx), t = fy * fy * (3 - 2 * fy);
  const a = hash(wrap(i), wrap(j), seed), b = hash(wrap(i + 1), wrap(j), seed), c = hash(wrap(i), wrap(j + 1), seed), d = hash(wrap(i + 1), wrap(j + 1), seed);
  return (a * (1 - s) + b * s) * (1 - t) + (c * (1 - s) + d * s) * t;
}
const fbm = (u: number, v: number, period: number, seed: number) =>
  noise(u, v, period, seed) * 0.55 + noise(u, v, period * 2, seed + 1) * 0.3 + noise(u, v, period * 4, seed + 2) * 0.15;

type RGB = [number, number, number];
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
const mix = (a: RGB, b: RGB, k: number): RGB => { const t = Math.max(0, Math.min(1, k)); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
const step = (lo: number, hi: number, x: number) => { const t = Math.max(0, Math.min(1, (x - lo) / (hi - lo))); return t * t * (3 - 2 * t); };

export function texture(w: number, h: number, pixel: (u: number, v: number, x: number, y: number) => RGB, colour = true): THREE.DataTexture {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = pixel((x + 0.5) / w, (y + 0.5) / h, x, y), i = (y * w + x) * 4;
      data[i] = Math.max(0, Math.min(255, c[0])); data[i + 1] = Math.max(0, Math.min(255, c[1])); data[i + 2] = Math.max(0, Math.min(255, c[2])); data[i + 3] = 255;
    }
  const t = new THREE.DataTexture(data, w, h);
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** A tangent-space normal map from the slopes of a height painting (red channel). */
export function normalsFrom(height: Uint8ClampedArray | Uint8Array, size: number, strength: number): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  const h = (x: number, y: number) => height[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength, dy = (h(x, y + 1) - h(x, y - 1)) * strength; // data rows run up in v
      const len = Math.hypot(dx, dy, 1);
      out.set([128 - (dx / len) * 127, 128 - (dy / len) * 127, 128 + 127 / len, 255], (y * size + x) * 4);
    }
  return out;
}
function normalMap(size: number, height: (u: number, v: number) => number, strength: number): THREE.DataTexture {
  const h = texture(size, size, (u, v) => { const k = height(u, v) * 255; return [k, k, k]; }, false);
  const t = texture(size, size, () => [128, 128, 255], false);
  (t.image.data as Uint8Array).set(normalsFrom(h.image.data as Uint8Array, size, strength));
  return t;
}

export interface Line { x: number; z: number; w: number; d: number; ring?: number; half?: 1 | -1 } // half: only the side of a ring towards +z or -z

/**
 * The whole ground in one painting: pale sandy earth with fine grain, darker worn patches,
 * red earth along one side and faded chalk lines. `W` and `D` are its size in metres.
 */
export function ground(W: number, D: number, redFrom: number, lines: Line[], res = 768, kind: string = 'sand'): THREE.MeshStandardMaterial {
  const h = Math.round((res * D) / W);
  const turf = kind === 'astro';
  // earth, pale patches, dark patches, the ground beside the pitch
  const soils: Record<string, string[]> = {
    sand: ['#c4a477', '#d8bf95', '#a8835a', '#96542f'], clay: ['#a9653c', '#bd7c4e', '#85482a', '#6f8036'],
    accra: ['#9d9c96', '#b0aea6', '#86847e', '#6e6c68'], // a concrete court beside a tarred road
    kumasi: ['#b57a4e', '#c99266', '#965c38', '#8a4a2a'], bibiani: ['#a8552e', '#bd6c40', '#88401f', '#54702c'],
    village: ['#d6bc8e', '#e8d4ac', '#bc9e70', '#b98f5e'], market: ['#8f7458', '#a88c6c', '#6f573f', '#5c4632'],
  };
  const [sand, pale, dark, red] = (soils[kind] ?? soils.sand!).map(rgb) as [ReturnType<typeof rgb>, ReturnType<typeof rgb>, ReturnType<typeof rgb>, ReturnType<typeof rgb>];
  const chalk = rgb('#efe6d3'), green = rgb('#76783a'), paved = kind === 'accra';
  const painted = (x: number, z: number) => {
    let paint = 0;
    for (const l of lines) {
      const off = l.ring ? Math.abs(Math.hypot(x - l.x, z - l.z) - l.ring) - l.w / 2 : Math.max(Math.abs(x - l.x) - l.w / 2, Math.abs(z - l.z) - l.d / 2);
      if (l.half && (z - l.z) * l.half < 0) continue;
      paint = Math.max(paint, 1 - step(-0.01, 0.05, off));
    }
    return paint;
  };
  const map = texture(res, h, (u, v, px, py) => {
    const x = (u - 0.5) * W, z = (0.5 - v) * D; // where this pixel lies in the world
    if (turf) {
      // mown stripes across the pitch, black rubber crumbs, crisp painted lines
      let c = rgb(Math.floor((z + D) / 2.4) % 2 ? '#3b9144' : '#32803b');
      c = mix(c, rgb('#1f5427'), step(0.55, 0.85, fbm(u, v, 30, 61)) * 0.5);
      const g = (noise(u, v, 256, 7) - 0.5) * 22 + (hash(px, py, 1) - 0.5) * 34;
      c = hash(px, py, 62) > 0.985 ? rgb('#151b16') : [c[0] + g * 0.6, c[1] + g, c[2] + g * 0.5];
      return mix(c, rgb('#eef4ee'), painted(x, z) * 0.92);
    }
    let c = mix(sand, pale, step(0.45, 0.75, fbm(u, v, 9, 3)));
    c = mix(c, dark, step(0.5, 0.78, fbm(u, v, 17, 11)) * 0.7);
    const edge = x - redFrom + (fbm(u, v, 24, 5) - 0.5) * 2.4;
    c = mix(c, red, step(0, 1.4, edge));
    c = mix(c, green, step(0.66, 0.82, fbm(u, v, 40, 21)) * step(8, 12, Math.abs(x)) * (paved ? 0 : 0.55)); // weeds at the edges
    if (paved && edge < 0 && (Math.abs(((x + W) % 3.2) - 1.6) < 0.025 || Math.abs(((z + D) % 3.2) - 1.6) < 0.025)) c = dark; // joints between slabs
    // grain: coarse crumbs and fine sand
    const grain = (noise(u, v, 256, 7) - 0.5) * 26 + (hash(px, py, 1) - 0.5) * 30;
    c = [c[0] + grain, c[1] + grain, c[2] + grain * 0.9];
    if (hash(px >> 1, py >> 1, 9) > 0.992) c = mix(c, dark, 0.8);
    const paint = painted(x, z);
    return paint ? mix(c, chalk, paint * (0.35 + 0.55 * step(0.3, 0.6, noise(u, v, 120, 31)))) : c;
  });
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  const bumps = normalMap(256, (u, v) => fbm(u, v, 32, 41) * 0.7 + noise(u, v, 128, 42) * 0.3, 2.2);
  bumps.repeat.set(W / 3, D / 3);
  const material = new THREE.MeshStandardMaterial({ map, normalMap: bumps, roughness: turf ? 0.82 : 0.96, normalScale: new THREE.Vector2(turf ? 0.4 : 1, turf ? 0.4 : 1) });
  // one painting cannot hold sand grains for a whole pitch: a small tile of them is laid over it
  const grains = texture(256, 256, (u, v, px, py) => { const k = 205 + (noise(u, v, 64, 51) - 0.5) * 70 + (hash(px, py, 52) - 0.5) * 60 + (hash(px >> 2, py >> 2, 53) > 0.95 ? -55 : 0); return [k, k, k]; }, false);
  // The red channel separates the white paint from even the brightest
  // grass blades. Fade only the paint, sharing one texture across both times.
  const lineDim = new THREE.Uniform(0);
  if (turf) material.userData.lineDim = lineDim;
  material.userData.detail = { map: grains, repeat: [W / 2.2, D / 2.2] };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.lineDim = lineDim;
    shader.uniforms.grains = { value: grains };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D grains; uniform float lineDim;')
      .replace('#include <map_fragment>', `#include <map_fragment>\n      diffuseColor.rgb *= 1.0 - lineDim * smoothstep(.11, .46, diffuseColor.r);
      diffuseColor.rgb *= texture2D(grains, vMapUv * vec2(${(W / 2.2).toFixed(2)}, ${(D / 2.2).toFixed(2)})).r * 1.25;`);
  };
  return material;
}

const cache = new Map<string, THREE.MeshStandardMaterial>();
const cached = (key: string, make: () => THREE.MeshStandardMaterial) => { let m = cache.get(key); if (!m) cache.set(key, (m = make())); return m; };

let roughWall: THREE.DataTexture | undefined;
/** Painted cement block wall: rain streaks, splashed earth at the foot, cracks and bare patches. */
export const plaster = (tint: string) => cached('p' + tint, () => {
  const base = rgb(tint), dirt = rgb('#7a5a3c'), bare = rgb('#8f8578'), crack = rgb('#4a4038');
  const map = texture(256, 256, (u, v, px, py) => {
    let c = mix(base, dirt, step(0.5, 0.8, fbm(u, v, 5, 2)) * 0.3);
    c = mix(c, dirt, step(0.45, 0.85, noise(u, 0.5, 48, 4)) * step(0.45, 1, v) * 0.45); // streaks from the top
    c = mix(c, dirt, (1 - step(0.02, 0.28, v + (fbm(u, v, 12, 8) - 0.5) * 0.2)) * 0.75); // splash at the foot
    if (fbm(u, v, 7, 13) > 0.7) c = mix(bare, dirt, noise(u, v, 60, 14) * 0.5);
    if (Math.abs(fbm(u, v, 6, 17) - 0.5) < 0.005 && noise(u, v, 3, 18) > 0.62) c = crack;
    const g = (hash(px, py, 5) - 0.5) * 14;
    return [c[0] + g, c[1] + g, c[2] + g];
  });
  roughWall ??= normalMap(128, (u, v) => fbm(u, v, 24, 19), 1.6); // one for every wall
  return new THREE.MeshStandardMaterial({ map, normalMap: roughWall, roughness: 0.93 });
});

/** Old zinc roofing: ridges, rust and a few newer sheets. */
export const rust = (tint: string) => cached('r' + tint, () => {
  const base = rgb(tint), brown = rgb('#6d3a22'), orange = rgb('#a8603a'), zinc = rgb('#9a9690');
  const map = texture(256, 256, (u, v, px, py) => {
    let c = mix(base, brown, step(0.4, 0.7, fbm(u, v, 6, 23)));
    c = mix(c, orange, step(0.55, 0.8, fbm(u, v, 14, 24)) * 0.7);
    if (noise(u, 0.3, 7, 25) > 0.72) c = mix(c, zinc, 0.6);
    const ridge = 0.78 + 0.3 * Math.abs(Math.sin(u * Math.PI * 22)), g = (hash(px, py, 6) - 0.5) * 18;
    return [c[0] * ridge + g, c[1] * ridge + g, c[2] * ridge + g];
  });
  return new THREE.MeshStandardMaterial({ map, roughness: 0.7, metalness: 0.25 });
});
