// Realistic-proportioned, skinned people built from MakeHuman's CC0 base mesh
// (see scripts/build-people.mjs). Kits and skin are painted per person, and the
// movement is animated in code.
import * as THREE from 'three';
import { BONE_NAMES, BONE_PARENT, SHAPES } from './people-data';
import { subdivide, type Mesh as Raw } from './subdivide';
import { hairStyle, shirtNumber } from './hair';
import { FACES, type Hair } from './look';

export type Bone = (typeof BONE_NAMES)[number];
export const SKINS = ['#6b3f27', '#7c4a2d', '#56321f', '#8b5a38', '#63391f'];
export type Shape = 'player' | 'elder' | 'woman';
export interface Look { shirt: string; shorts: string; skin: string; shoes?: string; socks?: string; hair?: string; shape?: Shape; far?: boolean; style?: Hair; face?: number; number?: number }

const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

interface Parts {
  position: THREE.BufferAttribute; normal: THREE.BufferAttribute; skinIndex: THREE.BufferAttribute;
  skinWeight: THREE.BufferAttribute; index: THREE.BufferAttribute; region: Uint8Array; ao: Float32Array; hairTop: number; surface: THREE.BufferAttribute;
}
const cache = new Map<string, Parts>();
let fine = false;
/** Computers subdivide heads; phones keep the lighter mesh to stay smooth. */
export function setDetail(whole: boolean) { if (whole !== fine) { fine = whole; cache.clear(); } }

function parts(shape: Shape, lod: number): Parts {
  const key = shape + lod;
  let p = cache.get(key);
  if (!p) {
    const data = SHAPES.find((s) => s.name === shape)!, l = data.lods[lod];
    let m: Raw = {
      position: Array.from(new Int16Array(bytes(l.p).buffer), (x) => x / 10000),
      normal: Array.from(new Int8Array(bytes(l.n).buffer), (x) => x / 127),
      bone: Array.from(bytes(l.b)),
      weight: Array.from(bytes(l.w), (x) => x / 255),
      region: Array.from(bytes(l.r)),
      ao: Array.from(bytes(l.o), (x) => x / 255),
      index: Array.from(new Uint16Array(bytes(l.i).buffer)),
    };
    const near = lod === 0 && data.lods.length > 1;
    if (near && fine) {
      const neck = data.joints[BONE_NAMES.indexOf('head')][1] - 0.05, at = m.position;
      m = subdivide(m, (a, b, c) => [a, b, c].every((v) => at[v * 3 + 1] > neck));
    }
    p = {
      position: new THREE.BufferAttribute(Float32Array.from(m.position), 3),
      normal: new THREE.BufferAttribute(Float32Array.from(m.normal), 3),
      skinIndex: new THREE.BufferAttribute(Uint16Array.from(m.bone), 4),
      skinWeight: new THREE.BufferAttribute(Float32Array.from(m.weight), 4),
      index: new THREE.BufferAttribute(m.position.length / 3 > 65535 ? Uint32Array.from(m.index) : Uint16Array.from(m.index), 1),
      region: Uint8Array.from(m.region),
      hairTop: m.region.reduce((top, r, i) => (r === 5 ? Math.max(top, m.position[i * 3 + 1]) : top), 0),
      ao: Float32Array.from(m.ao),
      // per vertex: how rough the surface is, and whether light passes into it (skin)
      surface: new THREE.BufferAttribute(Float32Array.from(m.region.flatMap((r) => [[0.52, 1], [0.86, 0], [0.9, 0], [0.92, 0], [0.45, 0], [0.8, 0], [0.4, 1], [0.15, 0], [0.1, 0]][r])), 2),
    };
    cache.set(key, p);
  }
  return p;
}

/**
 * One material for every body. Roughness differs by surface (skin, cloth, boots, eyes), cloth
 * gets a fine procedural grain, and skin gets a cheap stand-in for subsurface scattering:
 * warm light wrapping round the edges, as if some passed through.
 */
const skinMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
skinMaterial.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec2 bodyKind; varying vec2 vSurface; varying vec3 vBody;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurface = bodyKind; vBody = position;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      varying vec2 vSurface; varying vec3 vBody;
      float grain(vec3 p){ return fract(sin(dot(floor(p), vec3(12.99, 78.23, 37.72))) * 43758.55); }`)
    .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.93 + 0.14 * grain(vBody * mix(210.0, 90.0, vSurface.y));')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      // cloth has a weave: tilt the normal by the slope of the grain
      vec3 thread = vBody * 140.0; float here = grain(thread);
      vec3 weave = vec3(grain(thread + vec3(1,0,0)), grain(thread + vec3(0,1,0)), grain(thread + vec3(0,0,1))) - here;
      // soft creases running across the cloth, deeper at the waist and elbows
      float crease = sin(vBody.y * 95.0 + sin(vBody.x * 31.0) * 2.4 + vBody.z * 17.0) * 0.6 + sin(vBody.y * 41.0 - vBody.x * 53.0) * 0.4;
      normal = normalize(normal + (weave * 0.12 + vec3(0.0, crease * 0.2, 0.0)) * (1.0 - vSurface.y));`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurface.x;')
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.0);
      totalEmissiveRadiance += vSurface.y * diffuseColor.rgb * vec3(0.55, 0.16, 0.08) * (0.18 + rim);`);
};
skinMaterial.customProgramCacheKey = () => 'small-posts-body';
const SAND = new THREE.Color('#b9824f');

/** Colour by body region, with a little cloth variation and sand low down. */
function colours(p: Parts, look: Look): THREE.BufferAttribute {
  const list = [look.skin, look.shirt, look.shorts, look.socks ?? '#e9e4d8', look.shoes ?? '#23232a', look.hair ?? '#140d09', '#5a2e26', '#d9d2c6', '#1b0f09'].map((c) => new THREE.Color(c));
  const out = new Float32Array(p.region.length * 3), c = new THREE.Color();
  for (let i = 0; i < p.region.length; i++) {
    const r = p.region[i], x = p.position.getX(i), y = p.position.getY(i), z = p.position.getZ(i);
    const noise = Math.abs(Math.sin(x * 91.7 + y * 47.3 + z * 63.1) * 43758.5) % 1;
    // shade the undersides (chin, arms, hems) so bodies read as round, not flat
    const ao = p.ao[i];
    c.copy(list[r]).multiplyScalar(r === 7 || r === 8 ? 0.85 : (0.96 + noise * 0.08) * (0.35 + 0.65 * ao));
    if (r === 5 && look.style === 'Skin fade') c.lerp(list[0], Math.max(0, Math.min(1, (p.hairTop - y - 0.035) / 0.05))); // fades into the skin at the sides
    if (r === 5 && look.style === 'Waves') c.multiplyScalar(1 + 0.9 * Math.max(0, Math.sin((z * 1.6 + Math.abs(x)) * 260)));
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
  chestAt: THREE.Vector3; // where the chest bone rests
}

export function person(look: Look): Person {
  const shape = SHAPES.find((s) => s.name === (look.shape ?? 'player'))!;
  const p = parts(shape.name as Shape, look.far && shape.lods.length > 1 ? 1 : 0);
  const geometry = new THREE.BufferGeometry();
  for (const key of ['position', 'normal', 'skinIndex', 'skinWeight'] as const) geometry.setAttribute(key, p[key]);
  geometry.setAttribute('color', colours(p, look));
  geometry.setAttribute('bodyKind', p.surface);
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
    rest[upper].setFromUnitVectors(dir, new THREE.Vector3(Math.sign(dir.x) * 0.1, -1, 0).normalize());
    // the elbow too: hang the forearm almost straight, a touch forward, as a relaxed arm does
    const w = shape.joints[BONE_NAMES.indexOf(lower) + 1];
    const fore = new THREE.Vector3(w[0] - b[0], w[1] - b[1], w[2] - b[2]).normalize();
    const hang = new THREE.Vector3(Math.sign(dir.x) * 0.06, -1, 0.1).normalize().applyQuaternion(rest[upper].clone().invert());
    rest[lower].setFromUnitVectors(fore, hang);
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
  const person = { root, bones, rest, height: shape.height, hips: shape.joints[0][1], chestAt: new THREE.Vector3(...(shape.joints[BONE_NAMES.indexOf('chest')] as [number, number, number])) };
  if (!look.far) dressHead(person, p, shape, look);
  pose(person, {});
  return person;
}

/** Face shape, hairstyle and shirt number, for players seen up close. */
function dressHead(person: Person, p: Parts, shape: (typeof SHAPES)[number], look: Look) {
  const head = shape.joints[BONE_NAMES.indexOf('head')];
  const [wide, tall] = [[1, 1], [1.07, 0.97], [0.95, 1.07], [1.1, 1], [0.92, 1.02]][look.face ?? 0] ?? [1, 1];
  if (FACES[look.face ?? 0]) person.bones.head.scale.set(wide, tall, (wide + 1) / 2);
  const scalp: THREE.Vector3[] = [], back = { y: person.chestAt.y + 0.08, z: 0 };
  for (let i = 0; i < p.region.length; i++) {
    const x = p.position.getX(i), y = p.position.getY(i), z = p.position.getZ(i);
    if (p.region[i] === 5 && y > head[1] + 0.06) scalp.push(new THREE.Vector3(x - head[0], y - head[1], z - head[2]));
    if (p.region[i] === 1 && Math.abs(x) < 0.09 && Math.abs(y - back.y) < 0.09) back.z = Math.min(back.z, z);
  }
  const hair = look.style && hairStyle(look.style, scalp);
  if (hair) {
    const mesh = new THREE.Mesh(hair, new THREE.MeshStandardMaterial({ color: look.hair ?? '#140d09', roughness: 0.95 }));
    mesh.castShadow = true;
    person.bones.head.add(mesh);
  }
  if (look.number) shirtNumber(person, look.number, new THREE.Color(look.shirt).getHSL({ h: 0, s: 0, l: 0 }).l > 0.6 ? '#111318' : '#ffffff', back);
}

export interface Pose {
  stride?: number; // phase of the run cycle, radians
  run?: number; // 0 standing .. 1 sprinting
  speed?: number; // metres per second; if given it chooses between standing, walking and running
  kick?: number; // 0..1 through a kick, right leg
  slide?: boolean; // lunging tackle
  cheer?: boolean;
  sit?: boolean;
  carry?: boolean; // one hand up to a basin on the head
  t?: number; // clock, for breathing and jumping
  back?: number; // 0..1 running backwards, facing the ball
  side?: number; // -1..1 side-stepping
  stumble?: number; // 0..1 knocked off balance
  fall?: number; // 0..1 through going down and getting up again
  despair?: boolean; // hands on head
  arm?: number; lean?: number; // how this person runs
  ready?: number; // 0..1 on their toes: knees bent, arms loose, watching the ball
  surge?: number; // -1 braking .. 1 driving off
  dribble?: boolean; // ball at feet: lower, arms out for balance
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
  p.bones[name].quaternion.setFromAxisAngle(local, angle).multiply(p.rest[name]);
}

// Joint angles through one stride, in degrees, eight steps from the moment the heel lands.
// Shapes follow the usual gait curves for walking and running.
const WALK = { hip: [28, 22, 8, -6, -12, 4, 24, 32], knee: [5, 18, 8, 4, 22, 62, 56, 14], ankle: [0, -3, 5, 10, -14, -6, 0, 0] };
const RUNNING = { hip: [34, 22, 2, -16, -8, 26, 56, 48], knee: [22, 44, 32, 22, 64, 118, 94, 34], ankle: [6, 20, 18, -22, -16, 0, 6, 6] };

/** Smooth (Catmull-Rom) reading of a looping curve at `u` in 0..1, returned in radians. */
function at(curve: number[], u: number) {
  const n = curve.length, x = (((u % 1) + 1) % 1) * n, i = Math.floor(x), f = x - i;
  const [a, b, c, d] = [-1, 0, 1, 2].map((k) => curve[(i + k + n) % n]);
  return ((b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))) * Math.PI) / 180;
}
const Y = new THREE.Vector3(0, 1, 0);
const twist = (p: Person, name: Bone, y: number) => p.bones[name].quaternion.premultiply(q.setFromAxisAngle(Y, y));
const smooth = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);

export function pose(p: Person, o: Pose) {
  const speed = o.speed ?? (o.run ?? 0) * 6, t = o.t ?? 0;
  const move = smooth(0.05, 1.2, speed), run = smooth(2, 4.5, speed), sprint = smooth(5.5, 7.8, speed);
  const u = ((o.stride ?? 0) / (Math.PI * 2)) * ((o.back ?? 0) > 0.5 ? -1 : 1), // backwards: the cycle reverses
    side = Math.abs(o.side ?? 0), breathe = Math.sin(t * 1.9) * 0.02 * (1 - move), sway = Math.sin(t * 0.8) * 0.02 * (1 - move);
  const low = Math.max((o.ready ?? 0) * (1 - move), o.dribble ? 0.6 : 0), surge = (o.surge ?? 0) * move;
  const shift = Math.sin(t * 2.3) * 0.06 * (o.ready ?? 0) * (1 - move); // weight from foot to foot
  const legs = (['L', 'R'] as const).map((side, i) => {
    const phase = u + i * 0.5;
    const read = (key: 'hip' | 'knee' | 'ankle') => move * THREE.MathUtils.lerp(at(WALK[key], phase), at(RUNNING[key], phase) * (1 + sprint * 0.12), run);
    const dip = i === 0 ? shift : -shift;
    const hip = read('hip') + 0.05 * (1 - move) + low * 0.3 + dip, knee = read('knee') + 0.1 * (1 - move) + low * 0.55 + dip * 2, ankle = read('ankle') + low * 0.25 + dip;
    // side-stepping: legs open and close sideways, and swing less forward
    const out = (i === 0 ? 1 : -1) * Math.sign(p.bones.thighL.position.x || 1);
    turn(p, `thigh${side}`, -hip * (1 - Math.abs(o.side ?? 0) * 0.75), (side === 'L' ? 0.015 : -0.015) + out * low * 0.07 * (1 - move) + out * Math.abs(o.side ?? 0) * (0.14 + 0.16 * Math.max(0, Math.sin((phase + 0.1) * Math.PI * 2))));
    turn(p, `shin${side}`, knee);
    turn(p, `foot${side}`, -ankle - (1 - move) * 0.05);
    return { hip, knee };
  });
  turn(p, 'spine', 0.04 + (0.09 * run + 0.06 * sprint) * (o.lean ?? 1) * (1 - (o.back ?? 0) * 1.4) + side * 0.12 + breathe + low * 0.2 + surge * (surge > 0 ? 0.2 : 0.26), sway);
  turn(p, 'chest', 0.04 * run + breathe, -sway);
  turn(p, 'neck', -0.06 * run - low * 0.08);
  turn(p, 'head', -0.06 * run - 0.04 * sprint - low * 0.08 + (o.dribble ? 0.22 : 0)); // eyes on the ball
  twist(p, 'chest', Math.sin(u * Math.PI * 2) * (0.07 + 0.08 * run) * move);
  // each arm swings against the leg on its own side
  turn(p, 'armL', -(legs[1].hip - 0.3 * run) * (0.4 + 0.15 * run) * (o.arm ?? 1) - low * 0.1, side * 0.12 + low * 0.24 * (Math.sign(p.bones.armL.position.x) || 1));
  turn(p, 'armR', -(legs[0].hip - 0.3 * run) * (0.4 + 0.15 * run) * (o.arm ?? 1) - low * 0.1, -side * 0.12 - low * 0.24 * (Math.sign(p.bones.armL.position.x) || 1));
  bend(p, 'foreL', 'armL', -(0.12 + run * 0.95 + low * 0.5 + Math.max(0, legs[1].hip) * 0.2));
  bend(p, 'foreR', 'armR', -(0.12 + run * 0.95 + low * 0.5 + Math.max(0, legs[0].hip) * 0.2));
  // put the lower foot on the ground; a runner also leaves it briefly
  const thigh = p.bones.shinL.position.length(), shin = p.bones.footL.position.length();
  const reach = Math.max(...legs.map(({ hip, knee }) => thigh * Math.cos(hip) + shin * Math.cos(hip - knee)));
  let hipY = p.hips - (thigh + shin - reach) + Math.max(0, -Math.cos(u * Math.PI * 4)) * 0.07 * run;

  if (o.kick !== undefined) {
    const back = o.kick < 0.35 ? o.kick / 0.35 : 1 - (o.kick - 0.35) / 0.3;
    const swing = o.kick < 0.35 ? 0 : Math.sin(Math.min(1, (o.kick - 0.35) / 0.65) * Math.PI);
    turn(p, 'thighR', Math.max(0, back) * 0.8 - swing * 1.35);
    turn(p, 'shinR', Math.max(0, back) * 1.4 + 0.1);
    turn(p, 'armL', -swing * 0.9, 0.5); turn(p, 'armR', swing * 0.5, -0.3);
    turn(p, 'chest', 0.15 - swing * 0.2);
    // the standing leg gives as the other swings through
    const give = Math.sin(o.kick * Math.PI);
    turn(p, 'thighL', -0.28 * give); turn(p, 'shinL', 0.5 * give);
    hipY -= 0.05 * give;
  }
  if (o.slide) {
    turn(p, 'thighR', -0.75); turn(p, 'shinR', 0.1); turn(p, 'thighL', 0.15); turn(p, 'shinL', 1.5);
    turn(p, 'armL', 0.5, 0.9); turn(p, 'armR', 0.5, -0.9); turn(p, 'chest', 0.35);
    hipY -= 0.42;
  }
  if (o.stumble) {
    const out = Math.sign(p.bones.armL.position.x) || 1, k = Math.sin(Math.min(1, o.stumble) * Math.PI);
    turn(p, 'armL', -0.4 * k, out * 1.3 * k); turn(p, 'armR', 0.5 * k, -out * 1.1 * k);
    turn(p, 'chest', 0.4 * k, 0.25 * k); hipY -= 0.08 * k;
  }
  if (o.fall !== undefined) {
    // down fast, lie a moment, push up again; the whole body tips from the root
    const down = o.fall < 0.25 ? o.fall / 0.25 : o.fall < 0.55 ? 1 : 1 - (o.fall - 0.55) / 0.45;
    const out = Math.sign(p.bones.armL.position.x) || 1;
    turn(p, 'armL', -2.2 * down, out * 0.5 * down); turn(p, 'armR', -2.0 * down, -out * 0.5 * down);
    bend(p, 'foreL', 'armL', -0.5 - down * 0.4); bend(p, 'foreR', 'armR', -0.5 - down * 0.4);
    turn(p, 'thighL', -0.2 * down); turn(p, 'thighR', -0.9 * down * (o.fall > 0.55 ? 1 : 0.3));
    turn(p, 'shinL', 0.4 * down); turn(p, 'shinR', 1.5 * down * (o.fall > 0.55 ? 1 : 0.4));
    hipY = THREE.MathUtils.lerp(p.hips, 0.2, down);
    p.root.rotation.x = down * 1.35;
    p.root.position.y = down * 0.04;
  }
  if (o.despair) {
    const out = Math.sign(p.bones.armL.position.x) || 1;
    turn(p, 'armL', -0.3, out * 2.3); turn(p, 'armR', -0.3, -out * 2.3);
    bend(p, 'foreL', 'armL', -2.1); bend(p, 'foreR', 'armR', -2.1);
    turn(p, 'head', 0.25);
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

/** Bake a posed person into a plain mesh in world space, for onlookers who stand still. */
export function freeze(p: Person): THREE.Mesh {
  p.root.updateMatrixWorld(true);
  const mesh = p.root.children[0] as THREE.SkinnedMesh;
  mesh.skeleton.update();
  const source = mesh.geometry, geometry = new THREE.BufferGeometry();
  const count = source.attributes.position.count, position = new Float32Array(count * 3), v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(source.attributes.position as THREE.BufferAttribute, i);
    mesh.applyBoneTransform(i, v).applyMatrix4(mesh.matrixWorld);
    position.set([v.x, v.y, v.z], i * 3);
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('color', source.attributes.color);
  geometry.setAttribute('bodyKind', source.attributes.bodyKind);
  geometry.setIndex(source.index);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, mesh.material);
}
