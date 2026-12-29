// PBR surfaces painted in code: colour plus a bump and roughness map.
import * as THREE from 'three';
import { paint, mat } from './kit';
import { fbm } from './sky';

const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

function speckle(c: CanvasRenderingContext2D, size: number, base: string, specks: string[], n: number, big: number, seed: number) {
  const rand = seeded(seed);
  c.fillStyle = base; c.fillRect(0, 0, size, size);
  for (let i = 0; i < n; i++) {
    c.fillStyle = specks[i % specks.length]; c.globalAlpha = 0.25 + rand() * 0.4;
    c.beginPath(); c.arc(rand() * size, rand() * size, rand() * (i % 50 === 0 ? big : 2.5) + 0.4, 0, Math.PI * 2); c.fill();
  }
  c.globalAlpha = 1;
}

/** A tangent-space normal map from the slopes of a height painting. */
export function normalsFrom(height: Uint8ClampedArray, size: number, strength: number): Uint8Array {
  const out = new Uint8Array(size * size * 4);
  const h = (x: number, y: number) => height[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      // rows of the painting run downwards, texture v runs upwards
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength, dy = (h(x, y - 1) - h(x, y + 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      out.set([128 - (dx / len) * 127, 128 - (dy / len) * 127, 128 + 127 / len, 255], (y * size + x) * 4);
    }
  return out;
}

function normalMap(height: THREE.CanvasTexture, strength: number): THREE.DataTexture {
  const el = height.image as HTMLCanvasElement, size = el.width;
  const data = normalsFrom(el.getContext('2d')!.getImageData(0, 0, size, size).data, size, strength);
  const t = new THREE.DataTexture(data, size, size);
  t.flipY = false; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.copy(height.repeat);
  t.needsUpdate = true;
  return t;
}

function surface(colour: THREE.CanvasTexture | null, height: THREE.CanvasTexture | null, fallback: string, rx: number, ry: number, roughness: number, bumpScale: number) {
  if (!colour || !height) return mat(fallback);
  for (const t of [colour, height]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); }
  height.colorSpace = THREE.NoColorSpace;
  // canvas textures are flipped on upload, data textures are not: flip the rows to match
  const n = normalMap(height, bumpScale);
  const rows = n.image.data as Uint8Array, size = n.image.width, flipped = new Uint8Array(rows.length);
  for (let y = 0; y < size; y++) flipped.set(rows.subarray(y * size * 4, (y + 1) * size * 4), (size - 1 - y) * size * 4);
  rows.set(flipped);
  return new THREE.MeshStandardMaterial({ map: colour, normalMap: n, roughnessMap: height, roughness });
}

export const laterite = () => surface(
  paint(1024, 1024, (c) => {
    speckle(c, 1024, '#b56a3a', ['#97522c', '#cd8d56', '#8a4a28', '#dca670'], 14000, 14, 7);
    for (let px = 0; px < 1024; px += 16)
      for (let py = 0; py < 1024; py += 16) {
        const n = fbm(px / 150, py / 150) - 0.47;
        c.fillStyle = n > 0 ? `rgba(240,200,150,${Math.min(0.4, n * 1.1)})` : `rgba(95,45,20,${Math.min(0.4, -n * 1.1)})`;
        c.fillRect(px, py, 16, 16);
      }
  }),
  paint(512, 512, (c) => speckle(c, 512, '#d8d8d8', ['#777', '#fff', '#999'], 9000, 6, 8)),
  '#b56a3a', 4, 5, 1, 2.2);

export const plaster = (tint: string) => surface(
  paint(512, 512, (c) => speckle(c, 512, tint, ['#00000055', '#ffffff55', '#8a5a3855'], 2600, 26, 9)),
  paint(512, 512, (c) => speckle(c, 512, '#dddddd', ['#888', '#fff'], 5000, 8, 10)),
  tint, 3, 1, 0.95, 1.4);

export const rust = (tint: string) => surface(
  paint(256, 256, (c) => {
    speckle(c, 256, tint, ['#5d2f1c', '#c07a46', '#3f2418'], 900, 22, 12);
    for (let x = 0; x < 256; x += 16) { c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(x, 0, 5, 256); c.fillStyle = 'rgba(255,230,200,.18)'; c.fillRect(x + 8, 0, 3, 256); }
  }),
  paint(256, 256, (c) => { c.fillStyle = '#888'; c.fillRect(0, 0, 256, 256); for (let x = 0; x < 256; x += 16) { c.fillStyle = '#fff'; c.fillRect(x + 6, 0, 7, 256); } }),
  tint, 3, 1, 0.75, 3);
