// Leafy trees, palms and grass, built leaf by leaf.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const leafMats = ['#4a6b25', '#5d7f2c', '#38541d'].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, side: THREE.DoubleSide }));
const bark = new THREE.MeshStandardMaterial({ color: '#5a432e', roughness: 0.95 });

/** A pointed leaf, or a narrow blade. */
function leaf(length: number, width: number) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, width / 2, 0.02, length / 2, 0, 0, length, 0, 0, 0, 0, 0, length, -width / 2, 0.02, length / 2], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(12).fill(0), 2));
  g.computeVertexNormals();
  return g;
}

function cloud(rand: () => number, at: THREE.Vector3, r: number, n: number, out: THREE.BufferGeometry[][]) {
  const o = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2, y = rand() * 2 - 1, k = Math.sqrt(1 - y * y), d = r * (0.55 + 0.45 * rand());
    o.position.set(at.x + Math.cos(a) * k * d, at.y + y * d * 0.7, at.z + Math.sin(a) * k * d);
    o.rotation.set(rand() * 1.4 - 0.3, rand() * 6.3, rand() * 1.2 - 0.6);
    o.updateMatrix();
    out[y > 0.25 ? 1 : y < -0.3 ? 2 : 0].push(leaf(0.42, 0.24).applyMatrix4(o.matrix));
  }
}

export function tree(x: number, z: number, height: number, seed: number) {
  const rand = seeded(seed), group = new THREE.Group(), leaves: THREE.BufferGeometry[][] = [[], [], []];
  const limb = (from: THREE.Vector3, to: THREE.Vector3, r: number) => {
    const d = to.clone().sub(from), g = new THREE.CylinderGeometry(r * 0.6, r, d.length(), 6);
    g.translate(0, d.length() / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    g.translate(from.x, from.y, from.z);
    group.add(new THREE.Mesh(g, bark));
  };
  const top = new THREE.Vector3(0, height * 0.5, 0);
  limb(new THREE.Vector3(), top, 0.3);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.3 + rand(), end = new THREE.Vector3(Math.cos(a) * (1 + rand()), height * (0.68 + rand() * 0.24), Math.sin(a) * (1 + rand()));
    limb(top, end, 0.13);
    cloud(rand, end, 1.15 + rand() * 0.5, 150, leaves);
  }
  cloud(rand, new THREE.Vector3(0, height, 0), 1.4, 180, leaves);
  leaves.forEach((list, i) => { const m = new THREE.Mesh(mergeGeometries(list), leafMats[i]); m.castShadow = true; group.add(m); });
  group.position.set(x, 0, z);
  return group;
}

export function palm(x: number, z: number, height: number, seed: number) {
  const rand = seeded(seed), group = new THREE.Group();
  const lean = (rand() - 0.5) * 1.2;
  let at = new THREE.Vector3();
  for (let i = 1; i <= 7; i++) {
    const next = new THREE.Vector3(lean * (i / 7) ** 2, (height * i) / 7, 0), d = next.clone().sub(at);
    const g = new THREE.CylinderGeometry(0.15, 0.19, d.length() * 1.04, 8);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    g.translate((at.x + next.x) / 2, (at.y + next.y) / 2, 0);
    group.add(new THREE.Mesh(g, bark));
    at = next;
  }
  const blades: THREE.BufferGeometry[] = [], o = new THREE.Object3D();
  for (let f = 0; f < 11; f++) {
    const a = (f / 11) * 6.3 + rand() * 0.3, rise = 0.5 + rand() * 0.7, long = 2.4 + rand();
    // each frond arches up and then droops, with leaflets down both sides of its rib
    for (let i = 0; i < 16; i++) {
      const t = i / 16, out = t * long, up = Math.sin(t * Math.PI * 0.75) * rise - t * t * 1.1;
      for (const side of [-1, 1]) {
        o.position.set(at.x + Math.cos(a) * out, at.y + up, Math.sin(a) * out);
        o.rotation.set(0.35, -a + Math.PI / 2 + side * 1.05, 0, 'YXZ');
        o.updateMatrix();
        blades.push(leaf(0.75 * (1 - t * 0.55), 0.13).applyMatrix4(o.matrix));
      }
    }
  }
  const crown = new THREE.Mesh(mergeGeometries(blades), leafMats[f(seed)]);
  crown.castShadow = true; group.add(crown);
  group.position.set(x, 0, z);
  return group;
}
const f = (n: number) => n % 2;

/** A clump of thin blades. */
export function tuft(): THREE.BufferGeometry {
  const rand = seeded(7), o = new THREE.Object3D(), blades: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    o.position.set((rand() - 0.5) * 0.18, 0, (rand() - 0.5) * 0.18);
    o.rotation.set(-1.1 - rand() * 0.45, rand() * 6.3, 0, 'YXZ');
    o.updateMatrix();
    blades.push(leaf(0.22 + rand() * 0.2, 0.035).applyMatrix4(o.matrix));
  }
  return mergeGeometries(blades);
}
