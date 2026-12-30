// Loose things just off the pitch: crates, tyres, cans, clay pots and a glass-fronted box. The
// ball knocks them as it reaches the edge, and a hard shot breaks what can break. They never go
// onto the pitch and never change what the match does.
import * as THREE from 'three';
import { FIELD } from '../../game/sim';
import { S, box, mat } from './kit';
import { body, corners, rims, simulate, wake, asleep, type Body } from './physics';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { brokenPot, wholePot, brokenPane, POT_HEIGHT, type Shard } from './shatter';

const HX = (FIELD.w / 2) * S, HZ = (FIELD.h / 2) * S;
const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const KNOCK = 2.5, BREAK = 9; // metres per second

/** One mesh for each colour of a thing built from many blocks, to spare the phone draw calls. */
function fused(group: THREE.Group) {
  const by = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const m of group.children as THREE.Mesh[]) {
    m.updateMatrix();
    by.set(m.material as THREE.Material, [...(by.get(m.material as THREE.Material) ?? []), m.geometry.clone().applyMatrix4(m.matrix)]);
  }
  group.clear();
  for (const [material, parts] of by) { const o = new THREE.Mesh(mergeGeometries(parts), material); o.castShadow = o.receiveShadow = true; group.add(o); }
  return group;
}

interface Loose { b: Body; home: THREE.Vector3; turn: THREE.Quaternion; cool: number; shards?: Body[]; y: number }

export function props(scene: THREE.Scene) {
  const group = new THREE.Group(); group.name = 'props'; scene.add(group);
  const all: Loose[] = [], shards: Body[] = [];

  const clay = new THREE.MeshStandardMaterial({ color: '#a4512f', roughness: 0.85, side: THREE.DoubleSide });
  const glass = new THREE.MeshPhysicalMaterial({ color: '#bfe0e4', roughness: 0.03, metalness: 0, ior: 1.52, transparent: true, opacity: 0.55, side: THREE.DoubleSide, envMapIntensity: 2, depthWrite: false });
  const rubber = mat('#1b1b1b');
  const tin = new THREE.MeshStandardMaterial({ color: '#c4c8cc', roughness: 0.3, metalness: 0.8 });
  const red = new THREE.MeshStandardMaterial({ color: '#b3262a', roughness: 0.35, metalness: 0.4 });

  const add = (obj: THREE.Object3D, points: THREE.Vector3[], mass: number, x: number, y: number, z: number, turn = 0): Loose => {
    obj.position.set(x, y, z); obj.rotation.y = turn; group.add(obj);
    const item: Loose = { b: body(obj, points, mass), home: obj.position.clone(), turn: obj.quaternion.clone(), cool: 0, y };
    all.push(item); return item;
  };
  const shadowed = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };

  const crate = (x: number, z: number, turn: number, up = 0) => {
    const o = new THREE.Group();
    o.add(box(0.42, 0.3, 0.32, '#8c6a3c'), box(0.44, 0.05, 0.34, '#6d5130', 0, 0.1, 0), box(0.44, 0.05, 0.34, '#6d5130', 0, -0.1, 0));
    add(fused(o), corners(0.44, 0.3, 0.34), 3, x, 0.15 + up, z, turn);
  };
  const tyre = (x: number, z: number, up = 0) => {
    const o = new THREE.Group(), ring = shadowed(new THREE.TorusGeometry(0.27, 0.1, 8, 20), rubber);
    ring.rotation.x = Math.PI / 2; o.add(ring);
    add(o, rims(0.37, 0.2, 10), 6, x, 0.1 + up, z);
  };
  const canGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.17, 12);
  const can = (x: number, z: number, up: number, m: THREE.Material) => add(shadowed(canGeo, m), rims(0.055, 0.17, 6), 0.25, x, 0.085 + up, z);

  const rand = seeded(91);
  const pieces = (list: Shard[], m: THREE.Material, mass: number) =>
    list.map((s) => {
      const o = shadowed(s.geometry, m); o.visible = false; o.userData.shard = true; o.userData.at = s.centre; group.add(o);
      const b = body(o, s.points, mass); shards.push(b); return b;
    });
  const potGeo = wholePot();
  const pot = (x: number, z: number) => {
    const o = new THREE.Group(), skin = shadowed(potGeo, clay);
    skin.position.y = -POT_HEIGHT / 2; o.add(skin);
    const item = add(o, corners(0.34, POT_HEIGHT, 0.34), 4, x, POT_HEIGHT / 2, z);
    item.shards = pieces(brokenPot(rand), clay, 0.25);
  };
  // a small glass-fronted box, the kind bread and pies are sold from
  const showcase = (x: number, z: number, turn: number) => {
    const stand = new THREE.Group();
    stand.add(box(0.95, 0.42, 0.5, '#2f6a8a', 0, 0.21, 0), box(0.99, 0.05, 0.54, '#d9d0bd', 0, 0.44, 0), box(0.99, 0.05, 0.54, '#d9d0bd', 0, 1.03, 0));
    for (const sx of [-0.47, 0.47]) stand.add(box(0.04, 0.58, 0.04, '#d9d0bd', sx, 0.74, 0.24), box(0.04, 0.58, 0.5, '#2f6a8a', sx, 0.74, 0));
    for (let i = 0; i < 4; i++) stand.add(box(0.16, 0.09, 0.16, '#d79a4a', -0.3 + i * 0.2, 0.52, 0));
    fused(stand).position.set(x, 0, z); stand.rotation.y = turn; group.add(stand);
    const front = new THREE.Vector3(0, 0.46, 0.25).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn).add(stand.position);
    const pane = new THREE.PlaneGeometry(0.9, 0.55); pane.translate(0, 0.275, 0);
    const o = shadowed(pane, glass); o.castShadow = false;
    const item = add(o, corners(0.9, 0.55, 0.02), 5, front.x, front.y, front.z, turn);
    item.shards = pieces(brokenPane(rand, 0.9, 0.55), glass, 0.12);
    item.shards.forEach((s) => (s.obj.userData.turn = turn));
  };

  // behind each goal line, either side of the goal, and along the camera's side of the pitch
  for (const end of [-1, 1]) {
    const z = end * (HZ + 0.45);
    pot(-4.6 * end, z); pot(-5.15 * end, z + end * 0.12); pot(-5.7 * end, z);
    showcase(5.6 * end, end * (HZ + 0.7), end > 0 ? Math.PI : 0);
    crate(3.6 * end, z, 0.2); crate(4.1 * end, z + end * 0.1, -0.3); crate(3.85 * end, z, 0, 0.31);
    tyre(-7.4 * end, z); tyre(-7.4 * end, z, 0.21); tyre(-8.2 * end, z + end * 0.1);
    can(2.9 * end, z, 0, tin); can(3.02 * end, z, 0, red); can(2.96 * end, z, 0.175, tin);
  }
  for (const z of [-16, -5, 8, 17]) {
    crate(HX + 0.6, z, 1.3); tyre(HX + 0.75, z + 1.1);
    can(HX + 0.45, z - 0.8, 0, red); can(HX + 0.47, z - 0.66, 0, tin);
  }

  const at = new THREE.Vector3(), was = new THREE.Vector3(), vel = new THREE.Vector3(), away = new THREE.Vector3();
  let started = false;

  function smash(item: Loose, speed: number) {
    item.b.obj.visible = false;
    const centre = item.b.obj.position, base = item.y - POT_HEIGHT / 2;
    for (const s of item.shards!) {
      const o = s.obj, home = o.userData.at as THREE.Vector3, turn = o.userData.turn as number | undefined;
      // the pieces stand exactly where the whole thing stood, then fly
      if (turn === undefined) o.position.set(centre.x + home.x, base + home.y, centre.z + home.z);
      else o.position.copy(home).applyAxisAngle(THREE.Object3D.DEFAULT_UP, turn).add(centre), o.rotation.set(0, turn, 0);
      o.visible = true;
      s.vel.set(away.x * speed * 0.18 + (rand() - 0.5) * 1.6, rand() * 2.2, away.z * speed * 0.18 + (rand() - 0.5) * 1.6);
      s.spin.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(14);
      wake(s);
    }
  }

  function update(ball: THREE.Vector3, dt: number) {
    if (dt <= 0) return;
    // the speed it arrived with, not the speed it bounced off with
    if (started) at.copy(ball).sub(was).divideScalar(dt); else at.set(0, 0, 0);
    started = true; was.copy(ball);
    const speed = at.length();
    if (speed > 45) { vel.set(0, 0, 0); return; } // it was placed, not kicked
    const hard = Math.max(speed, vel.length());
    const toward = speed >= vel.length() ? at : vel;
    for (const item of all) {
      item.cool = Math.max(0, item.cool - dt);
      const b = item.b, p = b.obj.position;
      if (!b.obj.visible || item.cool > 0 || hard < KNOCK) continue;
      if (Math.hypot(ball.x - p.x, ball.z - p.z) > Math.min(b.radius, 0.45) + 0.55 || ball.y > p.y + b.radius + 0.25) continue;
      away.set(p.x - ball.x, 0, p.z - ball.z).normalize().addScaledVector(toward, 0.4 / (toward.length() || 1)).setY(0).normalize();
      item.cool = 0.5;
      if (item.shards && hard > BREAK) { smash(item, hard); continue; }
      const got = Math.min(6, (0.8 * hard) / Math.max(1, b.mass));
      b.vel.addScaledVector(away, got); b.vel.y += got * 0.4;
      b.spin.set(away.z, (rand() - 0.5) * 0.6, -away.x).multiplyScalar(got * 2.5);
      wake(b);
    }
    vel.copy(at);
    simulate([...all.map((i) => i.b), ...shards], dt, { x: HX, z: HZ }, { x: HX + 2.2, z: HZ + 1.15 });
  }

  /** A new match: everything stands where it did. */
  function reset() {
    for (const item of all) {
      item.b.obj.visible = true; item.b.obj.position.copy(item.home); item.b.obj.quaternion.copy(item.turn);
      item.b.vel.set(0, 0, 0); item.b.spin.set(0, 0, 0); item.b.still = 1; item.cool = 0;
    }
    for (const s of shards) { s.obj.visible = false; s.obj.quaternion.identity(); s.still = 1; }
    started = false; vel.set(0, 0, 0);
  }

  return { update, reset, count: () => ({ bodies: all.length, shards: shards.length, awake: [...all.map((i) => i.b), ...shards].filter((b) => b.obj.visible && !asleep(b)).length }) };
}
