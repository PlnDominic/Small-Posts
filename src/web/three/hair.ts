// Hairstyles and shirt numbers, fixed to the bones of a player.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paint } from './kit';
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
  if (style === 'Afro') {
    const g = new THREE.IcosahedronGeometry(size.x * 0.66, 3), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 1 + (rand(Math.round(p.getX(i) * 900) + Math.round(p.getY(i) * 70)) - 0.5) * 0.1; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.9, p.getZ(i) * k); }
    g.computeVertexNormals();
    place(g, new THREE.Vector3(centre.x, box.max.y - size.x * 0.36, centre.z - size.z * 0.14));
  } else if (style === 'Short twists') {
    every(130).forEach((p, i) => place(new THREE.IcosahedronGeometry(0.011 + rand(i) * 0.006, 0), p.clone().setY(p.y + 0.006)));
  } else if (style === 'Dreadlocks') {
    every(110).forEach((p, i) => {
      // short locks over the face, brushed back; long ones behind
      if (p.z > centre.z + size.z * 0.08) {
        const short = new THREE.CapsuleGeometry(0.0038, 0.022 + rand(i) * 0.014, 2, 5);
        short.translate(0, -0.02, 0); short.rotateX(1.3 + rand(i + 5) * 0.25); short.rotateY((rand(i + 3) - 0.5) * 0.8);
        place(short, p.clone().setY(p.y + 0.005));
        return;
      }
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

/** A number on the back of the shirt. */
export function shirtNumber(person: Person, n: number, ink: string, back: { y: number; z: number }) {
  const tex = paint(128, 128, (c) => {
    c.font = '900 92px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    // edged, so it reads over stripes and hoops as well
    c.lineWidth = 12; c.lineJoin = 'round'; c.strokeStyle = ink === '#111318' ? '#ffffff' : '#111318'; c.strokeText(String(n), 64, 68);
    c.fillStyle = ink; c.fillText(String(n), 64, 68);
  });
  if (!tex) return null;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2 }));
  plane.rotation.y = Math.PI;
  const bone = person.bones.chest, at = person.chestAt;
  plane.position.set(0, back.y - at.y, back.z - at.z - 0.012);
  bone.add(plane);
  return plane;
}
