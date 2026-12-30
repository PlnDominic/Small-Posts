// Voronoi fracture, done once when the game loads: clay pots and a pane of glass are cut into
// their pieces in advance, so breaking one only swaps the whole thing for its shards.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type Point = [number, number];

/** The Voronoi cell of every seed inside a rectangle, cut out by half-planes. */
export function cells(seeds: Point[], x0: number, y0: number, x1: number, y1: number, others: Point[] = seeds): Point[][] {
  return seeds.map(([ax, ay]) => {
    let poly: Point[] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    for (const [bx, by] of others) {
      if (bx === ax && by === ay) continue;
      const nx = bx - ax, ny = by - ay, mid = (nx * (ax + bx) + ny * (ay + by)) / 2;
      const side = ([x, y]: Point) => x * nx + y * ny - mid;
      const next: Point[] = [];
      poly.forEach((p, i) => {
        const q = poly[(i + 1) % poly.length], a = side(p), b = side(q);
        if (a <= 0) next.push(p);
        if (a * b < 0) next.push([p[0] + ((q[0] - p[0]) * a) / (a - b), p[1] + ((q[1] - p[1]) * a) / (a - b)]);
      });
      poly = next;
      if (!poly.length) break;
    }
    return poly;
  });
}

/** A polygon, filled with a fan split fine enough to bend round a pot. */
function patch(poly: Point[], place: (p: Point) => THREE.Vector3, split: number) {
  const mid: Point = [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length];
  const verts: number[] = [];
  const tri = (a: Point, b: Point, c: Point, n: number) => {
    if (!n) { for (const p of [a, b, c]) verts.push(...place(p).toArray()); return; }
    const half = (p: Point, q: Point): Point => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const ab = half(a, b), bc = half(b, c), ca = half(c, a);
    tri(a, ab, ca, n - 1); tri(ab, b, bc, n - 1); tri(ca, bc, c, n - 1); tri(ab, bc, ca, n - 1);
  };
  poly.forEach((p, i) => tri(mid, p, poly[(i + 1) % poly.length], split));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.computeVertexNormals();
  return { geometry: g, mid };
}

export interface Shard { geometry: THREE.BufferGeometry; centre: THREE.Vector3; points: THREE.Vector3[] }

function shard(poly: Point[], place: (p: Point) => THREE.Vector3, split: number): Shard {
  const { geometry, mid } = patch(poly, place, split), centre = place(mid);
  geometry.translate(-centre.x, -centre.y, -centre.z);
  return { geometry, centre, points: poly.map((p) => place(p).sub(centre)) };
}

/** The outline of a water pot: how wide it is at each height from the foot (0) to the lip (1). */
export const potRadius = (v: number) => (v > 0.86 ? 0.13 + (v - 0.86) * 0.35 : 0.11 + Math.sin(Math.min(1, v / 0.86) * Math.PI * 0.93) * 0.14);
export const POT_HEIGHT = 0.52;

export function brokenPot(rand: () => number, pieces = 14): Shard[] {
  const around = 1.5, seeds: Point[] = Array.from({ length: pieces }, () => [rand() * around, rand() * POT_HEIGHT]);
  // the pot closes on itself, so the seeds repeat on each side
  const all = [-around, 0, around].flatMap((dx) => seeds.map(([x, y]): Point => [x + dx, y]));
  const own = all.slice(pieces, pieces * 2);
  const place = ([x, y]: Point) => {
    const a = (x / around) * Math.PI * 2, rad = potRadius(y / POT_HEIGHT);
    return new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad);
  };
  return cells(own, -around, 0, around * 2, POT_HEIGHT, all).filter((p) => p.length > 2).map((p) => shard(p, place, 1));
}

export function wholePot(): THREE.BufferGeometry {
  const profile = Array.from({ length: 14 }, (_, i) => new THREE.Vector2(potRadius(i / 13), (i / 13) * POT_HEIGHT));
  return mergeGeometries([new THREE.LatheGeometry([new THREE.Vector2(0.001, 0), ...profile], 20)]);
}

/** A pane standing in the x-y plane, cracked outward from a point low in the middle. */
export function brokenPane(rand: () => number, w: number, h: number, pieces = 18): Shard[] {
  const seeds: Point[] = Array.from({ length: pieces }, (_, i) => {
    const a = rand() * Math.PI * 2, far = 0.05 + Math.pow(i / pieces, 1.4) * Math.max(w, h) * 0.7;
    return [Math.max(-w / 2, Math.min(w / 2, Math.cos(a) * far)), Math.max(0, Math.min(h, h * 0.4 + Math.sin(a) * far))];
  });
  const place = ([x, y]: Point) => new THREE.Vector3(x, y, 0);
  return cells(seeds, -w / 2, 0, w / 2, h).filter((p) => p.length > 2).map((p) => shard(p, place, 0));
}
