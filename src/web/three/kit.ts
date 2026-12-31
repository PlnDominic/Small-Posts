// Small helpers for building the low-poly street. All art is made in code.
import * as THREE from 'three';
import { FIELD } from '../../game/sim';

export const S = 0.3; // one game unit in metres
/** Half the pitch, and the ground laid round it, in metres. `fitPitch` brings them up to date. */
export let HX = (FIELD.w / 2) * S, HZ = (FIELD.h / 2) * S, GW = 52, GD = 72;
export function fitPitch() {
  HX = (FIELD.w / 2) * S; HZ = (FIELD.h / 2) * S;
  GW = 52 + (FIELD.w - 76) * S; GD = 72 + (FIELD.h - 150) * S;
}
export const wx = (x: number) => (x - FIELD.w / 2) * S;
export const wz = (y: number) => (y - FIELD.h / 2) * S;

const mats = new Map<string, THREE.MeshStandardMaterial>();
export function mat(color: string): THREE.MeshStandardMaterial {
  let m = mats.get(color);
  if (!m) mats.set(color, (m = new THREE.MeshStandardMaterial({ color, roughness: 0.82 })));
  return m;
}
const geos = new Map<string, THREE.BufferGeometry>();
function geo(key: string, make: () => THREE.BufferGeometry) {
  let g = geos.get(key);
  if (!g) geos.set(key, (g = make()));
  return g;
}
export function mesh(g: THREE.BufferGeometry, color: string, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(g, mat(color));
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}
export const box = (w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, shadow = true) =>
  mesh(geo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)), color, x, y, z, shadow);
export const cyl = (top: number, bottom: number, h: number, color: string, x = 0, y = 0, z = 0, sides = 8) =>
  mesh(geo(`c${top},${bottom},${h},${sides}`, () => new THREE.CylinderGeometry(top, bottom, h, sides)), color, x, y, z);
export const ball3 = (r: number, color: string, x = 0, y = 0, z = 0, detail = 10) =>
  mesh(geo(`s${r},${detail}`, () => new THREE.SphereGeometry(r, detail, Math.max(6, detail - 2))), color, x, y, z);
export const capsule = (r: number, l: number, color: string, x = 0, y = 0, z = 0) =>
  mesh(geo(`k${r},${l}`, () => new THREE.CapsuleGeometry(r, l, 3, 8)), color, x, y, z);

/** A canvas texture; returns null where there is no 2D canvas. */
export function paint(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture | null {
  const el = document.createElement('canvas');
  el.width = w; el.height = h;
  const c = el.getContext('2d');
  if (!c) return null;
  draw(c);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
