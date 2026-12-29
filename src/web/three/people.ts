// Realistic-proportioned, skinned people built from MakeHuman's CC0 base mesh
// (see scripts/build-people.mjs). Kits and skin are painted per person, and the
// movement is animated in code.
import * as THREE from 'three';
import { BONE_NAMES, BONE_PARENT, SHAPES } from './people-data';

export type Bone = (typeof BONE_NAMES)[number];
export const SKINS = ['#6b3f27', '#7c4a2d', '#56321f', '#8b5a38', '#63391f'];
export type Shape = 'player' | 'elder' | 'woman';
export interface Look { shirt: string; shorts: string; skin: string; shoes?: string; socks?: string; hair?: string; shape?: Shape; far?: boolean }

const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

interface Parts {
  position: THREE.BufferAttribute; normal: THREE.BufferAttribute; skinIndex: THREE.BufferAttribute;
  skinWeight: THREE.BufferAttribute; index: THREE.BufferAttribute; region: Uint8Array;
}
const cache = new Map<string, Parts>();
function parts(shape: Shape, lod: number): Parts {
  const key = shape + lod;
  let p = cache.get(key);
  if (!p) {
    const l = SHAPES.find((s) => s.name === shape)!.lods[lod];
    const pos = Float32Array.from(new Int16Array(bytes(l.p).buffer), (x) => x / 10000);
    p = {
      position: new THREE.BufferAttribute(pos, 3),
      normal: new THREE.BufferAttribute(Float32Array.from(new Int8Array(bytes(l.n).buffer), (x) => x / 127), 3),
      skinIndex: new THREE.BufferAttribute(Uint16Array.from(bytes(l.b)), 4),
      skinWeight: new THREE.BufferAttribute(Float32Array.from(bytes(l.w), (x) => x / 255), 4),
      index: new THREE.BufferAttribute(new Uint16Array(bytes(l.i).buffer), 1),
      region: bytes(l.r),
    };
    cache.set(key, p);
  }
  return p;
}

const skinMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });
const SAND = new THREE.Color('#b9824f');

/** Colour by body region, with a little cloth variation and sand low down. */
function colours(p: Parts, look: Look): THREE.BufferAttribute {
  const list = [look.skin, look.shirt, look.shorts, look.socks ?? '#e9e4d8', look.shoes ?? '#23232a', look.hair ?? '#140d09', '#5a2e26', '#d9d2c6', '#1b0f09'].map((c) => new THREE.Color(c));
  const out = new Float32Array(p.region.length * 3), c = new THREE.Color();
  for (let i = 0; i < p.region.length; i++) {
    const r = p.region[i], x = p.position.getX(i), y = p.position.getY(i), z = p.position.getZ(i);
    const noise = Math.abs(Math.sin(x * 91.7 + y * 47.3 + z * 63.1) * 43758.5) % 1;
    c.copy(list[r]).multiplyScalar(r === 7 || r === 8 ? 1 : 0.93 + noise * 0.14);
    if (r >= 2 && r <= 4) c.lerp(SAND, Math.max(0, 0.7 - y) * (0.2 + noise * 0.15)); // sand on socks and boots
    out.set([c.r, c.g, c.b], i * 3);
  }
  return new THREE.BufferAttribute(out, 3);
}

export interface Person {
  root: THREE.Group;
  bones: Record<Bone, THREE.Bone>;
  rest: Record<Bone, THREE.Quaternion>; // arms brought down from the modelling pose
  height: number;
  hips: number;
}

export function person(look: Look): Person {
  const shape = SHAPES.find((s) => s.name === (look.shape ?? 'player'))!;
  const p = parts(shape.name as Shape, look.far && shape.lods.length > 1 ? 1 : 0);
  const geometry = new THREE.BufferGeometry();
  for (const key of ['position', 'normal', 'skinIndex', 'skinWeight'] as const) geometry.setAttribute(key, p[key]);
  geometry.setAttribute('color', colours(p, look));
  geometry.setIndex(p.index);

  const bones = {} as Person['bones'];
  const rest = {} as Person['rest'];
  const list = BONE_NAMES.map((name, i) => {
    const bone = new THREE.Bone();
    bone.name = name;
    const at = shape.joints[i], up = BONE_PARENT[i] < 0 ? [0, 0, 0] : shape.joints[BONE_PARENT[i]];
    bone.position.set(at[0] - up[0], at[1] - up[1], at[2] - up[2]);
    bones[name] = bone;
    rest[name] = new THREE.Quaternion();
    return bone;
  });
  list.forEach((bone, i) => BONE_PARENT[i] >= 0 && list[BONE_PARENT[i]].add(bone));

  for (const [upper, lower] of [['armL', 'foreL'], ['armR', 'foreR']] as const) {
    const a = shape.joints[BONE_NAMES.indexOf(upper)], b = shape.joints[BONE_NAMES.indexOf(lower)];
    const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    rest[upper].setFromUnitVectors(dir, new THREE.Vector3(Math.sign(dir.x) * 0.16, -1, 0).normalize());
  }

  const mesh = new THREE.SkinnedMesh(geometry, skinMaterial);
  mesh.add(list[0]);
  mesh.bind(new THREE.Skeleton(list));
  mesh.castShadow = true; mesh.receiveShadow = true;
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  root.add(mesh);
  if (shape.name === 'woman') {
    // braids gathered at the back
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), new THREE.MeshStandardMaterial({ color: look.hair ?? '#140d09', roughness: 0.9 }));
    bun.position.set(0, shape.height - shape.joints[4][1] - 0.07, -0.1);
    bones.head.add(bun);
  }
  const person = { root, bones, rest, height: shape.height, hips: shape.joints[0][1] };
  pose(person, {});
  return person;
}

export interface Pose {
  stride?: number; // phase of the run cycle, radians
  run?: number; // 0 standing .. 1 sprinting
  kick?: number; // 0..1 through a kick, right leg
  slide?: boolean; // lunging tackle
  cheer?: boolean;
  sit?: boolean;
  carry?: boolean; // one hand up to a basin on the head
  t?: number; // clock, for breathing and jumping
}

const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
const q = new THREE.Quaternion(), local = new THREE.Vector3();

/** Set a bone to its rest, then swing forward/back (x) and out (z), in body axes. */
function turn(p: Person, name: Bone, x = 0, z = 0) {
  const b = p.bones[name];
  b.quaternion.setFromAxisAngle(Z, z).multiply(q.setFromAxisAngle(X, x)).multiply(p.rest[name]);
}
/** Bend an elbow about the body's side-to-side axis, whatever the upper arm is doing. */
function bend(p: Person, name: 'foreL' | 'foreR', parent: 'armL' | 'armR', angle: number) {
  local.copy(X).applyQuaternion(q.copy(p.rest[parent]).invert());
  p.bones[name].quaternion.setFromAxisAngle(local, angle);
}

export function pose(p: Person, o: Pose) {
  const run = o.run ?? 0, t = o.t ?? 0, s = Math.sin(o.stride ?? 0), c = Math.cos(o.stride ?? 0);
  const breathe = Math.sin(t * 1.9) * 0.02 * (1 - run);
  let hipY = p.hips + Math.abs(c) * 0.07 * run - 0.035 * run;
  turn(p, 'spine', 0.14 * run + breathe);
  turn(p, 'chest', 0.1 * run + breathe);
  turn(p, 'neck', -0.08 * run);
  turn(p, 'head', -0.06 * run);
  // forward is a negative swing for limbs hanging down; knees and elbows fold one way only
  turn(p, 'thighL', -s * 0.85 * run - 0.04);
  turn(p, 'thighR', s * 0.85 * run - 0.04);
  turn(p, 'shinL', 0.08 + run * (0.35 + Math.max(0, c) * 1.25));
  turn(p, 'shinR', 0.08 + run * (0.35 + Math.max(0, -c) * 1.25));
  turn(p, 'footL', -0.1 * run); turn(p, 'footR', -0.1 * run);
  turn(p, 'armL', s * 0.8 * run);
  turn(p, 'armR', -s * 0.8 * run);
  bend(p, 'foreL', 'armL', -(0.2 + run * 0.85));
  bend(p, 'foreR', 'armR', -(0.2 + run * 0.85));

  if (o.kick !== undefined) {
    const back = o.kick < 0.35 ? o.kick / 0.35 : 1 - (o.kick - 0.35) / 0.3;
    const swing = o.kick < 0.35 ? 0 : Math.sin(Math.min(1, (o.kick - 0.35) / 0.65) * Math.PI);
    turn(p, 'thighR', Math.max(0, back) * 0.8 - swing * 1.35);
    turn(p, 'shinR', Math.max(0, back) * 1.4 + 0.1);
    turn(p, 'armL', -swing * 0.9, 0.5); turn(p, 'armR', swing * 0.5, -0.3);
    turn(p, 'chest', 0.15 - swing * 0.2);
  }
  if (o.slide) {
    turn(p, 'thighR', -0.75); turn(p, 'shinR', 0.1); turn(p, 'thighL', 0.15); turn(p, 'shinL', 1.5);
    turn(p, 'armL', 0.5, 0.9); turn(p, 'armR', 0.5, -0.9); turn(p, 'chest', 0.35);
    hipY -= 0.42;
  }
  if (o.cheer) {
    const side = Math.sign(p.bones.armL.position.x) || 1, wave = Math.sin(t * 9) * 0.25;
    turn(p, 'armL', -0.2, side * (2.5 + wave)); turn(p, 'armR', -0.2, -side * (2.5 - wave));
    hipY += Math.abs(Math.sin(t * 7)) * 0.16;
  }
  if (o.sit) {
    turn(p, 'thighL', -1.5, 0.09); turn(p, 'thighR', -1.5, -0.09);
    turn(p, 'shinL', 1.5); turn(p, 'shinR', 1.5);
    bend(p, 'foreL', 'armL', -0.9); bend(p, 'foreR', 'armR', -0.9);
    hipY = 0.56;
  }
  if (o.carry) {
    const side = Math.sign(p.bones.armR.position.x) || -1;
    turn(p, 'armR', 0, side * 2.75); bend(p, 'foreR', 'armR', -0.15);
  }
  p.bones.pelvis.position.y = hipY;
}
