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
    place(top, new THREE.Vector3(centre.x, box.max.y, centre.z));
  } else if (style === 'Tied locs') {
    place(new THREE.SphereGeometry(.081, 16, 10).scale(1, .77, 1.16), new THREE.Vector3(centre.x, centre.y - .027, centre.z));
    const knot = new THREE.Vector3(centre.x, box.max.y - 0.003, centre.z - size.z * 0.31);
    for (let i = 0; i < 18; i++) {
      const a = i * Math.PI / 9, x = Math.sin(a), z = Math.cos(a);
      const path = new THREE.CatmullRomCurve3([
        new THREE.Vector3(centre.x + x * size.x * 0.45, centre.y - .028, centre.z + z * size.z * 0.43),
        new THREE.Vector3(centre.x + x * size.x * 0.34, box.max.y - 0.025, centre.z + z * size.z * 0.29),
        knot.clone().add(new THREE.Vector3(x * 0.021, 0, z * 0.021)),
        knot.clone().add(new THREE.Vector3(x * 0.04, 0.035 + rand(i) * 0.018, z * 0.04)),
        knot.clone().add(new THREE.Vector3(x * 0.061, 0.018, z * 0.061 - 0.018)),
      ]);
      parts.push(new THREE.TubeGeometry(path, 10, 0.009, 5));
    }
    place(new THREE.IcosahedronGeometry(0.042, 1), knot.clone().setY(knot.y + 0.028));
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
    every(110).forEach((p, i) => {
      // none over the face: there the close crop shows, and the locks fall behind it
      if (p.z > centre.z + size.z * 0.08) return;
      const long = 0.11 + rand(i) * 0.08;
      // thick at the root, fine at the tip
      const g = new THREE.CylinderGeometry(0.0058, 0.0016, long, 6, 5);
      g.translate(0, -long / 2, 0);
      // each lock hangs in its own slight curve
      const at = g.attributes.position, bend = (rand(i + 7) - 0.5) * 1.1, out = (rand(i + 19) - 0.5) * 0.9;
      for (let k = 0; k < at.count; k++) { const t = -at.getY(k) / long; at.setX(k, at.getX(k) + (bend * t * t + 0.07 * Math.sin(t * 7 + i)) * long); at.setZ(k, at.getZ(k) + (out * t * t + 0.07 * Math.cos(t * 6 + i)) * long); }
      g.computeVertexNormals();
      g.rotateX((p.z - centre.z) * -2.4); g.rotateZ((p.x - centre.x) * 2.4);
      // swing out from the scalp before falling, so a lock lies over the head and not through it
      const away = new THREE.Vector2(p.x - centre.x, Math.min(0, p.z - centre.z)).normalize();
      for (let k = 0; k < at.count; k++) {
        const t = THREE.MathUtils.clamp(Math.hypot(at.getX(k), at.getY(k), at.getZ(k)) / long, 0, 1), swing = Math.sin(t * Math.PI * 0.5) * long * 0.3;
        at.setXYZ(k, at.getX(k) + away.x * swing, at.getY(k), at.getZ(k) + away.y * swing);
      }
      g.computeVertexNormals();
      place(g, p);
    });
  } else {
    // braids: rows running from the forehead to the nape, with tails at the back
    for (let row = -3; row <= 3; row++) {
      const x = centre.x + (row / 7) * size.x * 0.95, lift = Math.sqrt(Math.max(0, 1 - (row / 3.6) ** 2));
      const path = new THREE.CatmullRomCurve3([0.42, 0.22, 0, -0.25, -0.46, -0.5].map((z, i) => new THREE.Vector3(x, centre.y + size.y * lift * [0.24, 0.42, 0.46, 0.38, 0.08, -0.4][i], centre.z + size.z * z)));
      parts.push(new THREE.TubeGeometry(path, 14, 0.012, 5));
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
