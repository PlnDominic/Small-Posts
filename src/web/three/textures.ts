// PBR surfaces painted in code: colour plus a bump and roughness map.
import * as THREE from 'three';
import { paint, mat } from './kit';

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

function surface(colour: THREE.CanvasTexture | null, height: THREE.CanvasTexture | null, fallback: string, rx: number, ry: number, roughness: number, bumpScale: number) {
  if (!colour || !height) return mat(fallback);
  for (const t of [colour, height]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); }
  height.colorSpace = THREE.NoColorSpace;
  return new THREE.MeshStandardMaterial({ map: colour, bumpMap: height, bumpScale, roughnessMap: height, roughness });
}

export const laterite = () => surface(
  paint(1024, 1024, (c) => speckle(c, 1024, '#b56a3a', ['#97522c', '#cd8d56', '#8a4a28', '#dca670'], 14000, 14, 7)),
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
