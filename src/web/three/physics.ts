// A small rigid-body solver for the loose things round the pitch: crates, tyres, cans and shards.
// Each body meets the ground at a handful of its own corner points; bodies push each other as balls.
// It only reads the match: nothing here can move the match ball or a player.
import * as THREE from 'three';

export interface Body {
  obj: THREE.Object3D;
  points: THREE.Vector3[]; // where it can touch the ground, from its centre
  radius: number;
  mass: number;
  vel: THREE.Vector3;
  spin: THREE.Vector3;
  still: number; // seconds at rest; asleep after a while
  seen: THREE.Vector3; // where it was when the count of seconds began
}

export function body(obj: THREE.Object3D, points: THREE.Vector3[], mass: number): Body {
  return { obj, points, mass, radius: Math.max(...points.map((p) => p.length())), vel: new THREE.Vector3(), spin: new THREE.Vector3(), still: 1, seen: obj.position.clone() };
}

const SLEEP = 0.8, STEP = 1 / 120;
const r = new THREE.Vector3(), v = new THREE.Vector3(), t = new THREE.Vector3(), c = new THREE.Vector3(), turn = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

export const wake = (b: Body) => { b.still = 0; b.seen.copy(b.obj.position); };
export const asleep = (b: Body) => b.still >= SLEEP;

/** An impulse at an offset from the centre. Inertia is taken as that of a ball the body's size. */
function push(b: Body, at: THREE.Vector3, impulse: THREE.Vector3) {
  b.vel.addScaledVector(impulse, 1 / b.mass);
  b.spin.addScaledVector(c.crossVectors(at, impulse), 1 / (0.4 * b.mass * b.radius * b.radius));
}

function ground(b: Body) {
  let deepest = 0;
  const inertia = 0.4 * b.mass * b.radius * b.radius;
  for (const p of b.points) {
    r.copy(p).applyQuaternion(b.obj.quaternion);
    const under = b.obj.position.y + r.y;
    if (under >= 0) continue;
    deepest = Math.min(deepest, under);
    v.crossVectors(b.spin, r).add(b.vel);
    if (v.y >= 0) continue;
    const arm = c.crossVectors(r, UP).lengthSq();
    const j = (-(v.y < -0.8 ? 1.25 : 1) * v.y) / (1 / b.mass + arm / inertia);
    push(b, r, t.set(0, j, 0));
    // friction, never more than the ground can give
    t.set(-v.x, 0, -v.z);
    const slide = t.length();
    if (slide > 1e-4) push(b, r, t.multiplyScalar(Math.min(0.7 * j, (slide * b.mass) / 3.5) / slide));
  }
  b.obj.position.y -= deepest;
  if (deepest < 0) { b.vel.multiplyScalar(0.996); b.spin.multiplyScalar(0.985); }
}

/**
 * Move every body on. `keep` is the pitch (half width, half length): anything that would roll onto
 * it is turned back, and `out` is how far things may travel before a wall stops them.
 */
export function simulate(bodies: Body[], dt: number, keep: { x: number; z: number }, out: { x: number; z: number }) {
  for (let left = Math.min(dt, 0.05); left > 1e-6; left -= STEP) {
    const h = Math.min(STEP, left);
    for (const b of bodies) {
      if (asleep(b) || !b.obj.visible) continue;
      b.vel.y -= 9.8 * h;
      b.obj.position.addScaledVector(b.vel, h);
      const w = b.spin.length();
      if (w > 1e-5) b.obj.quaternion.premultiply(turn.setFromAxisAngle(t.copy(b.spin).divideScalar(w), w * h)).normalize();
      ground(b);
      const at = b.obj.position, pad = Math.min(b.radius, 0.45), ix = keep.x + pad - Math.abs(at.x), iz = keep.z + pad - Math.abs(at.z);
      if (ix > 0 && iz > 0) { // back over the nearer edge
        if (ix < iz) { at.x += Math.sign(at.x || 1) * ix; b.vel.x = Math.abs(b.vel.x) * 0.3 * Math.sign(at.x || 1); }
        else { at.z += Math.sign(at.z || 1) * iz; b.vel.z = Math.abs(b.vel.z) * 0.3 * Math.sign(at.z || 1); }
      }
      for (const axis of ['x', 'z'] as const) if (Math.abs(at[axis]) > out[axis]) { at[axis] = Math.sign(at[axis]) * out[axis]; b.vel[axis] *= -0.3; }
      // at rest means it has stopped going anywhere, however it trembles where it sits
      if (at.distanceToSquared(b.seen) > 0.0016) { b.seen.copy(at); b.still = 0; }
      else { b.still += h; if (asleep(b)) { b.vel.set(0, 0, 0); b.spin.set(0, 0, 0); } }
    }
  }
  // whole bodies push each other apart; shards are left alone, there are too many to matter
  for (let i = 0; i < bodies.length; i++)
    for (let k = i + 1; k < bodies.length; k++) {
      const a = bodies[i], b = bodies[k];
      if ((asleep(a) && asleep(b)) || !a.obj.visible || !b.obj.visible || a.obj.userData.shard || b.obj.userData.shard) continue;
      t.copy(b.obj.position).sub(a.obj.position);
      const d = t.length(), min = (a.radius + b.radius) * 0.75;
      if (d >= min || d < 1e-4) continue;
      t.divideScalar(d);
      const closing = v.copy(b.vel).sub(a.vel).dot(t), give = a.mass + b.mass;
      a.obj.position.addScaledVector(t, -(min - d) * (b.mass / give)); b.obj.position.addScaledVector(t, (min - d) * (a.mass / give));
      if (closing < 0) { const j = (-1.3 * closing) / (1 / a.mass + 1 / b.mass); a.vel.addScaledVector(t, -j / a.mass); b.vel.addScaledVector(t, j / b.mass); }
      wake(a); wake(b);
    }
}

/** The corners of a box, or the two rims of a cylinder standing on its end. */
export const corners = (w: number, h: number, d: number) =>
  [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => new THREE.Vector3((x * w) / 2, (y * h) / 2, (z * d) / 2))));
export const rims = (radius: number, h: number, sides = 8) =>
  [-1, 1].flatMap((y) => Array.from({ length: sides }, (_, i) => new THREE.Vector3(Math.cos((i / sides) * Math.PI * 2) * radius, (y * h) / 2, Math.sin((i / sides) * Math.PI * 2) * radius)));
