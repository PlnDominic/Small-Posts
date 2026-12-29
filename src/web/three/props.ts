// The goat that wanders across and the taxi that stops play, modelled in code.
import * as THREE from 'three';

const mat = (color: string, roughness = 0.9, extra: THREE.MeshPhysicalMaterialParameters = {}) => new THREE.MeshPhysicalMaterial({ color, roughness, ...extra });
function add(to: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  to.add(m);
  return m;
}

/** A West African Dwarf goat: short legged, deep bellied, with a patched coat. Faces +x. */
export function goat() {
  const root = new THREE.Group();
  const coat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const dark = mat('#2a1d16'), horn = mat('#8d7b62', 0.6), eye = mat('#100a06', 0.2);
  const tan = new THREE.Color('#b08a60'), patch = new THREE.Color('#3d2a1e'), belly = new THREE.Color('#d9c7a6');
  /** Patches of colour, pale underneath, from where each point of the hide is. */
  const paint = (g: THREE.BufferGeometry, ox: number, oy: number) => {
    const p = g.attributes.position, out = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + ox, y = p.getY(i) + oy, z = p.getZ(i);
      const blot = Math.sin(x * 9.1 + Math.sin(y * 7) * 1.7) + Math.sin(z * 11.3 + x * 4.2);
      c.copy(tan).lerp(patch, THREE.MathUtils.smoothstep(blot, 0.5, 0.9)).lerp(belly, THREE.MathUtils.smoothstep(-y, -0.42, -0.3));
      c.multiplyScalar(0.92 + 0.16 * (Math.abs(Math.sin(x * 213 + y * 331 + z * 157) * 4375) % 1)); // hair
      out.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(out, 3));
    return g;
  };
  /** A smooth body: a solid of revolution along x through [position, radius] points. */
  const spindle = (points: [number, number][], sides = 20) => new THREE.LatheGeometry(points.map(([x, r]) => new THREE.Vector2(r, x)), sides).rotateZ(-Math.PI / 2);
  const body = spindle([[-0.42, 0], [-0.4, 0.12], [-0.3, 0.19], [-0.1, 0.23], [0.1, 0.22], [0.26, 0.19], [0.34, 0.13], [0.38, 0]]).scale(1, 1, 0.82);
  add(root, paint(body, 0, 0.52), coat, 0, 0.52, 0);
  const neck = new THREE.CylinderGeometry(0.075, 0.13, 0.34, 14).rotateZ(-0.75);
  add(root, paint(neck, 0.38, 0.66), coat, 0.38, 0.66, 0);
  const head = new THREE.Group();
  head.position.set(0.53, 0.8, 0);
  add(head, paint(spindle([[-0.1, 0], [-0.08, 0.08], [0.02, 0.095], [0.14, 0.06], [0.23, 0.042], [0.26, 0]], 14).scale(1, 1.05, 0.85).rotateZ(-0.4), 0.53, 0.8), coat);
  for (const s of [-1, 1]) {
    const h = add(head, new THREE.ConeGeometry(0.022, 0.17, 8), horn, -0.04, 0.12, s * 0.045);
    h.rotation.set(s * 0.25, 0, 0.7);
    const ear = add(head, new THREE.SphereGeometry(0.06, 10, 8).scale(0.6, 0.25, 1.25), dark, -0.04, 0.035, s * 0.13);
    ear.rotation.x = s * 0.35;
    add(head, new THREE.SphereGeometry(0.014, 8, 6), eye, 0.07, 0.035, s * 0.075);
  }
  add(head, new THREE.ConeGeometry(0.025, 0.11, 8).rotateX(Math.PI), dark, 0.1, -0.14, 0);
  root.add(head);
  add(root, new THREE.ConeGeometry(0.04, 0.17, 8).rotateZ(0.6), dark, -0.45, 0.68, 0);
  const legs = [[0.22, -0.11], [0.22, 0.11], [-0.26, -0.11], [-0.26, 0.11]].map(([x, z]) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.45, z);
    add(leg, paint(new THREE.CylinderGeometry(0.055, 0.03, 0.24, 10), x, 0.33), coat, 0, -0.12, 0);
    add(leg, new THREE.CylinderGeometry(0.028, 0.022, 0.18, 8), dark, 0, -0.32, 0);
    add(leg, new THREE.CylinderGeometry(0.03, 0.04, 0.05, 8), dark, 0.008, -0.425, 0);
    root.add(leg);
    return leg;
  });
  /** Trot: diagonal pairs swing together, and the head nods. */
  const walk = (t: number) => {
    legs.forEach((leg, i) => (leg.rotation.z = Math.sin(t * 9 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.4));
    head.rotation.z = Math.sin(t * 9) * 0.06;
  };
  root.scale.setScalar(1.15);
  return { root, walk };
}

/** A Ghanaian taxi: a small saloon with its four wings painted yellow. Long side along x. */
export function taxi() {
  const root = new THREE.Group();
  const gloss = (color: string) => mat(color, 0.35, { metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 2.2 });
  const paint = gloss('#1f4e9c'), wing = gloss('#f2b705'), glass = mat('#1b2630', 0.08, { metalness: 0.6, envMapIntensity: 2.5 });
  const rubber = mat('#121212'), steel = mat('#c9ccd1', 0.3, { metalness: 0.9 }), trim = mat('#17181b', 0.6);
  const slab = (points: [number, number][], width: number, round = 0.09) => {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: width - round * 2, bevelThickness: round, bevelSize: round, bevelSegments: 4, curveSegments: 16 });
    return g.translate(0, 0, -(width - round * 2) / 2);
  };
  // lower body, with the wheel arches cut up into it
  const body = new THREE.Shape();
  body.moveTo(-2.2, 0.45); body.lineTo(-1.92, 0.38); body.absarc(-1.45, 0.38, 0.47, Math.PI, 0, true); body.lineTo(0.98, 0.38);
  body.absarc(1.45, 0.38, 0.47, Math.PI, 0, true); body.lineTo(2.16, 0.42); body.quadraticCurveTo(2.3, 0.55, 2.24, 0.84);
  body.quadraticCurveTo(2.1, 1.0, 1.2, 1.08); body.lineTo(-1.6, 1.12); body.quadraticCurveTo(-2.22, 1.08, -2.26, 0.86); body.lineTo(-2.2, 0.45);
  add(root, new THREE.ExtrudeGeometry(body, { depth: 1.66, bevelThickness: 0.08, bevelSize: 0.06, bevelSegments: 4, curveSegments: 20 }).translate(0, 0, -0.83), paint);
  // cabin: glass, then the roof and pillars in paint
  add(root, slab([[-1.38, 1.08], [-0.98, 1.66], [0.42, 1.68], [1.14, 1.08]], 1.62), glass);
  add(root, slab([[-1.05, 1.62], [-0.9, 1.74], [0.34, 1.76], [0.55, 1.62]], 1.68, 0.05), paint);
  for (const s of [-1, 1]) {
    for (const [x, tilt] of [[-0.14, 0], [-1.18, -0.6], [0.78, 0.82]]) add(root, new THREE.BoxGeometry(0.09, 0.66, 0.05), paint, x, 1.36, s * 0.815).rotation.z = tilt;
    // the yellow wings over each wheel
    for (const [x, reach] of [[-1.45, -2.17], [1.45, 2.17]]) {
      const w = new THREE.Shape();
      w.moveTo(x - 0.5, 0.5); w.absarc(x, 0.38, 0.5, Math.PI * 0.93, Math.PI * 0.07, true); w.lineTo(reach, 0.55); w.lineTo(reach, 0.92);
      w.lineTo(x - Math.sign(x) * 0.62, 1.03); w.lineTo(x - Math.sign(x) * 0.62, 0.5); w.closePath();
      add(root, new THREE.ExtrudeGeometry(w, { depth: 0.05, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2, curveSegments: 20 }), wing, 0, 0, s > 0 ? 0.885 : -0.935);
    }
    for (const x of [-1.45, 1.45]) {
      add(root, new THREE.TorusGeometry(0.29, 0.11, 12, 24), rubber, x, 0.4, s * 0.8);
      add(root, new THREE.CylinderGeometry(0.22, 0.22, 0.14, 20).rotateX(Math.PI / 2), steel, x, 0.4, s * 0.82);
      for (let k = 0; k < 5; k++) add(root, new THREE.BoxGeometry(0.07, 0.3, 0.02), trim, x, 0.4, s * 0.9).rotation.z = (k / 5) * Math.PI;
      add(root, new THREE.SphereGeometry(0.055, 10, 8), steel, x, 0.4, s * 0.9);
    }
    add(root, new THREE.BoxGeometry(0.16, 0.1, 0.2), paint, 0.98, 1.18, s * 0.96); // mirrors
    add(root, new THREE.BoxGeometry(0.16, 0.03, 0.02), steel, -0.55, 0.95, s * 0.92); // door handles
    add(root, new THREE.BoxGeometry(0.16, 0.03, 0.02), steel, 0.35, 0.95, s * 0.92);
    add(root, new THREE.SphereGeometry(0.11, 14, 10).scale(0.45, 0.8, 1.2), mat('#fff6d8', 0.15, { emissive: '#fff0c0', emissiveIntensity: 0.6 }), 2.33, 0.8, s * 0.56);
    add(root, new THREE.BoxGeometry(0.06, 0.16, 0.26), mat('#a81717', 0.3, { emissive: '#5a0808' }), -2.32, 0.86, s * 0.6);
  }
  // and round the corners, so it reads as a taxi head on
  for (const x of [-2.27, 2.29]) for (const s of [-1, 1]) add(root, new THREE.BoxGeometry(0.06, 0.3, 0.3), wing, x, 0.78, s * 0.76);
  for (const x of [-2.27, 2.27]) add(root, new THREE.CapsuleGeometry(0.11, 1.5, 4, 10).rotateX(Math.PI / 2), trim, x, 0.52, 0);
  for (let k = 0; k < 4; k++) add(root, new THREE.BoxGeometry(0.02, 0.025, 0.7), steel, 2.32, 0.66 + k * 0.06, 0);
  add(root, new THREE.BoxGeometry(0.5, 0.18, 0.28), mat('#fff3c4', 0.4, { emissive: '#f2b705', emissiveIntensity: 0.35 }), -0.25, 1.87, 0);
  root.scale.setScalar(1.2);
  return root;
}
