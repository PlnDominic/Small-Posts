// Hairstyles and shirt numbers, fixed to the bones of a player.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Hair } from './look';
import type { Person } from './people';

const rand = (i: number) => Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;

/** `scalp` are points on the head where hair grows, measured from the head bone. */
export function hairStyle(style: Hair, scalp: THREE.Vector3[]): THREE.BufferGeometry | null {
  if (!scalp.length || style === 'Low cut' || style === 'Skin fade' || style === 'Waves') return null; // painted on
  const box = new THREE.Box3().setFromPoints(scalp), centre = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  const parts: THREE.BufferGeometry[] = [];
  const crown = scalp.filter((p) => p.y > centre.y - size.y * 0.15 || p.z < centre.z - size.z * 0.15);
  const every = (n: number) => crown.filter((_, i) => i % Math.max(1, Math.floor(crown.length / n)) === 0);
  const place = (g: THREE.BufferGeometry, at: THREE.Vector3) => parts.push(g.translate(at.x, at.y, at.z));
  if (style === 'High top') {
    // Rounded corners on a flat crown, narrower at the temples.
    const profile = [[0.35, -0.062], [0.47, -0.036], [0.48, 0.025], [0.46, 0.033], [0.39, 0.038], [0, 0.041]];
    const top = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(size.x * r, h)), 18);
    top.scale(1.16, 1, 1.08 * size.z / size.x);
    place(top, new THREE.Vector3(0, .119, .003));
    for (let i = 0; i < 100; i++) {
      const a = i * 2.4, r = Math.sqrt(i / 100);
      place(new THREE.IcosahedronGeometry(.009, 0),
        new THREE.Vector3(.064 * Math.cos(a) * r, .156 - .006 * r, .075 * Math.sin(a) * r));
    }
  } else if (style === 'Tied locs') {
    place(new THREE.SphereGeometry(.081, 16, 10).scale(1, .77, 1.16), new THREE.Vector3(centre.x, centre.y - .027, centre.z));
    const knot = new THREE.Vector3(centre.x, box.max.y - 0.016, centre.z - size.z * 0.31);
    for (let i = 0; i < 18; i++) {
      const a = i * Math.PI / 9, x = Math.sin(a), z = Math.cos(a);
      const path = new THREE.CatmullRomCurve3([
        new THREE.Vector3(centre.x + x * size.x * 0.45, centre.y - .028, centre.z + z * size.z * 0.43),
        new THREE.Vector3(centre.x + x * size.x * 0.34, box.max.y - 0.025, centre.z + z * size.z * 0.29),
        knot.clone().add(new THREE.Vector3(x * 0.021, 0, z * 0.021)),
        knot.clone().add(new THREE.Vector3(x * 0.032, 0.02 + rand(i) * 0.012, z * 0.032)),
        knot.clone().add(new THREE.Vector3(x * 0.048, 0.006, z * 0.048 - 0.014)),
      ]);
      parts.push(new THREE.TubeGeometry(path, 10, 0.0062, 5));
    }
    for (let i = 0; i < 40; i++) { const a = i * 2.4, t = (i + 0.5) / 40, r = Math.sqrt(1 - t * t);
      place(new THREE.IcosahedronGeometry(0.008 + rand(i) * 0.004, 0), knot.clone().add(new THREE.Vector3(Math.cos(a) * r * 0.026, 0.006 + t * 0.022, Math.sin(a) * r * 0.026))); }
  } else if (style === 'Coils') {
    // Distribute curls over an ellipsoid instead of relying on vertex density at each LOD.
    for (let i = 0; i < 108; i++) {
      const a = i * 2.4, t = (i + 0.5) / 108, r = Math.sqrt(1 - t * t);
      place(new THREE.IcosahedronGeometry(0.012 + rand(i) * 0.010, 1),
        new THREE.Vector3(centre.x + Math.cos(a) * size.x * 0.49 * r,
          centre.y - .016 + size.y * 0.53 * t + .005 * rand(i + 8), centre.z + Math.sin(a) * size.z * 0.48 * r));
    }
  } else if (style === 'Afro') {
    const g = new THREE.IcosahedronGeometry(size.x * 0.66, 3), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 1 + (rand(Math.round(p.getX(i) * 900) + Math.round(p.getY(i) * 70)) - 0.5) * 0.07; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.9, p.getZ(i) * k); }
    g.computeVertexNormals();
    const middle = new THREE.Vector3(centre.x, box.max.y - size.x * .36, centre.z - size.z * .14);
    place(g, middle);
    for (let i = 0; i < 160; i++) {
      const a = i * 2.4, t = (i + .5) * 1.54 / 160 - .54, r = Math.sqrt(1 - t * t);
      place(new THREE.IcosahedronGeometry(.012 + rand(i) * .006, 0),
        middle.clone().add(new THREE.Vector3(Math.cos(a) * r, t * .9, Math.sin(a) * r).multiplyScalar(size.x * .63)));
    }
  } else if (style === 'Short twists') {
    every(130).forEach((p, i) => place(new THREE.IcosahedronGeometry(0.011 + rand(i) * 0.006, 0), p.clone().setY(p.y + 0.006)));
  } else if (style === 'Dreadlocks') {
    // Sweep from the crown over the ears, keeping the ends close to the neck.
    for (let i = 0; i < 36; i++) {
      const a = 1.07 + i * (2 * Math.PI - 2.14) / 35;
      const x = Math.sin(a), z = Math.cos(a);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(.018*x, .125, .024*z),
        new THREE.Vector3(.061*x, .112 + .01*rand(i), .075*z),
        new THREE.Vector3(.081*x, .071, .104*z),
        new THREE.Vector3(.086*x, .029, .105*z - .008),
        new THREE.Vector3((.078+.016*rand(i+4))*x, -.015-.054*rand(i), .095*z-.025),
      ]);
      parts.push(new THREE.TubeGeometry(curve, 10, .006 + .002*rand(i), 5));
    }
  } else {
    // Follow the sculpted head from the hairline over the crown to the nape.
    for (let row = -4; row <= 4; row++) {
      const u = row / 4, drop = u*u;
      const path = new THREE.CatmullRomCurve3([
        new THREE.Vector3(.052*u, .072, .091-.025*drop),
        new THREE.Vector3(.056*u, .101-.01*drop, .077-.017*drop),
        new THREE.Vector3(.058*u, .131-.025*drop, .025),
        new THREE.Vector3(.058*u, .127-.024*drop, -.037),
        new THREE.Vector3(.054*u, .084-.018*drop, -.087+.018*drop),
        new THREE.Vector3(.045*u, .018, -.097+.018*drop),
        new THREE.Vector3(.04*u, -.04, -.078+.012*drop),
      ]);
      parts.push(new THREE.TubeGeometry(path, 20, .0046, 6).translate(0, -.003, 0));
    }
  }
  const flat = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  return mergeGeometries(flat);
}

/** Lay a print flat on the shirt, on the chest so it moves with the body. `behind` faces it backwards. */
export function print(person: Person, tex: THREE.Texture | null, w: number, h: number, x: number, y: number, z: number, behind = false) {
  if (!tex) return null;
  const key = `${w}x${h}`;
  let flat = planes.get(key);
  if (!flat) planes.set(key, (flat = new THREE.PlaneGeometry(w, h)));
  let skin = prints.get(tex);
  if (!skin) prints.set(tex, (skin = new THREE.MeshStandardMaterial({ map: tex, color: '#a9a9a9', transparent: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 })));
  const plane = new THREE.Mesh(flat, skin);
  if (behind) plane.rotation.y = Math.PI;
  const at = person.chestAt;
  plane.position.set(x, y - at.y, z - at.z);
  person.bones.chest.add(plane);
  return plane;
}
const planes = new Map<string, THREE.PlaneGeometry>(), prints = new Map<THREE.Texture, THREE.MeshStandardMaterial>();
