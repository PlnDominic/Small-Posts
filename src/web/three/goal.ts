// The netted pipe goal is a small portable one: white plastic pipe, short bars running back from the top, legs sloping
// down and out, a frame on the ground and a loose string net. Built facing +z (the net is behind).
import * as THREE from 'three';
import { GOAL, POLE_TOP } from '../../game/sim';
import { S, mesh } from './kit';

const H = GOAL.height * S, TOP = GOAL.top * S, DEPTH = GOAL.depth * S;
const PIPE = 0.052, CELL = 0.2, BALL = 0.17;
const WHITE = '#f2f0ea';
type P = [number, number, number];
const UP = new THREE.Vector3(0, 1, 0);

function pipe(group: THREE.Group, a: P, b: P, r = PIPE, colour = WHITE) {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), way = to.clone().sub(from);
  const rod = mesh(new THREE.CylinderGeometry(r, r, way.length(), 10), colour);
  rod.position.copy(from).add(to).multiplyScalar(0.5);
  rod.quaternion.setFromUnitVectors(UP, way.normalize());
  const joint = mesh(new THREE.SphereGeometry(r * 1.12, 10, 8), colour, ...a);
  const end = mesh(new THREE.SphereGeometry(r * 1.12, 10, 8), colour, ...b);
  group.add(rod, joint, end);
}

/** A lumpy stone, never quite the same shape twice. */
function stone(group: THREE.Group, x: number, y: number, z: number, r: number, seed: number) {
  const rock = mesh(new THREE.DodecahedronGeometry(r, 0), ['#8d8a83', '#a39f96', '#77746e'][seed % 3]!, x, y, z);
  rock.rotation.set(seed * 1.3, seed * 2.1, seed * 0.7);
  rock.scale.set(1.15, 0.75, 1);
  group.add(rock);
}

/** The other kinds of pole: a marker standing where each post would, with nothing across and no net. */
function marker(group: THREE.Group, kind: number, x: number) {
  const tall = POLE_TOP[kind]! * S, side = Math.sign(x);
  if (kind === 1) { // a bamboo stick pushed into the ground, stones packed round its foot
    const stick = new THREE.Group(); stick.position.set(x, 0, 0); stick.rotation.z = side * 0.035;
    pipe(stick, [0, 0, 0], [0, tall, 0], 0.055, '#c9a04a');
    for (let k = 1; k < 5; k++) { const node = mesh(new THREE.TorusGeometry(0.058, 0.012, 6, 14), '#7a5a20', 0, (tall * k) / 5, 0, false); node.rotation.x = Math.PI / 2; stick.add(node); }
    group.add(stick);
    for (let k = 0; k < 4; k++) stone(group, x + Math.cos(k * 1.7) * 0.11, 0.04, Math.sin(k * 1.7) * 0.11, 0.07, k + (side > 0 ? 1 : 0));
  } else if (kind === 2) { // stones piled up
    stone(group, x, 0.13, 0, 0.19, 1); stone(group, x + 0.04 * side, 0.31, 0.02, 0.13, 2); stone(group, x, tall - 0.02, -0.01, 0.09, 3);
  } else if (kind === 3) { // a pair of chale wote leant together
    for (const lean of [-1, 1]) {
      const sole = new THREE.Group(), colour = lean < 0 ? '#1f8a5b' : '#d8552f', long = tall * 1.15;
      sole.position.set(x + lean * 0.13, 0, 0); sole.rotation.z = lean * 0.38;
      const flat = mesh(new THREE.CapsuleGeometry(0.085, long - 0.17, 4, 12), colour, 0, long / 2, 0); flat.scale.set(0.3, 1, 1.05); sole.add(flat);
      for (const z of [-0.06, 0.06]) pipe(sole, [lean * 0.03, long * 0.72, 0], [lean * 0.03, long * 0.45, z], 0.012, '#f2f0ea');
      group.add(sole);
    }
  } else if (kind === 5) { // two cement-and-clay blocks, the top one set a little askew
    for (let k = 0; k < 2; k++) {
      const brick = mesh(new THREE.BoxGeometry(0.4 - k * 0.04, tall / 2 - 0.012, 0.19), k ? '#b4472a' : '#c4512f', x + k * 0.02 * side, tall / 4 + (tall / 2) * k, 0);
      brick.rotation.y = 0.18 * side + k * 0.22; group.add(brick);
    }
  } else { // two old tyres, one on the other
    for (let k = 0; k < 2; k++) {
      const tyre = mesh(new THREE.TorusGeometry(0.19, tall / 4, 10, 24), '#1d1d1f', x + k * 0.03 * side, tall / 4 + (tall / 2) * k, 0);
      tyre.rotation.x = Math.PI / 2; group.add(tyre);
    }
  }
}

/** How far the net's strings can move, and which way, at every point on them. */
interface Net { base: number[]; out: number[]; slack: number[] }

/** One sheet of net: `at(u, v)` places it, `n` is the way it bulges. Its edges are tied to the pipes. */
function sheet(net: Net, cu: number, cv: number, at: (u: number, v: number) => P, n: P) {
  const node = (i: number, j: number) => {
    const u = i / cu, v = j / cv, p = at(u, v);
    const slack = Math.sin(Math.PI * u) ** 0.5 * Math.sin(Math.PI * v) ** 0.5 || 0;
    // tied by hand, so no two squares hang quite alike
    const wob = Math.sin(i * 12.9 + j * 78.2) * 0.038 * slack, sag = slack * 0.055;
    return { p: [p[0] + n[0] * (sag + wob), p[1] + n[1] * (sag + wob) - sag * 0.4, p[2] + n[2] * (sag + wob)] as P, slack };
  };
  const line = (a: ReturnType<typeof node>, b: ReturnType<typeof node>) => {
    for (const end of [a, b]) { net.base.push(...end.p); net.out.push(...n); net.slack.push(end.slack); }
  };
  for (let i = 0; i <= cu; i++)
    for (let j = 0; j <= cv; j++) {
      if (i < cu) line(node(i, j), node(i + 1, j));
      if (j < cv) line(node(i, j), node(i, j + 1));
    }
}

export function makeGoal() {
  const group = new THREE.Group();
  let frame: THREE.Group | null = null, strings: THREE.LineSegments | null = null, net: Net = { base: [], out: [], slack: [] };
  let built = 0, kind = -1, age = 9, force = 0, moved = false;
  const hit = new THREE.Vector3();
  const material = new THREE.LineBasicMaterial({ color: WHITE, transparent: true, opacity: 0.85 });

  /** Rebuild for a goal `half` metres either side of the middle. */
  function set(half: number, poles = 0) {
    if (half === built && poles === kind) return;
    built = half; kind = poles;
    if (frame) group.remove(frame);
    if (strings) { group.remove(strings); strings.geometry.dispose(); strings = null; }
    frame = new THREE.Group();
    if (poles) {
      for (const x of [-half, half]) marker(frame, poles, x);
      group.add(frame);
      return;
    }
    for (const x of [-half, half]) {
      pipe(frame, [x, 0, 0], [x, H, 0]); // upright
      pipe(frame, [x, H, 0], [x, H, TOP]); // short top bar
      pipe(frame, [x, H, TOP], [x, PIPE, DEPTH]); // sloping back leg
      pipe(frame, [x, PIPE, 0], [x, PIPE, DEPTH], PIPE * 0.85); // ground, side
      // turns of string round the upright
      for (let k = 1; k < 7; k++) {
        const tie = mesh(new THREE.TorusGeometry(PIPE * 1.04, 0.006, 4, 12), '#d8d6cc', x, (H * k) / 7, 0, false);
        tie.rotation.x = Math.PI / 2; frame.add(tie);
      }
    }
    pipe(frame, [-half, H, 0], [half, H, 0]); // crossbar
    pipe(frame, [-half, PIPE, DEPTH], [half, PIPE, DEPTH], PIPE * 0.85); // ground, back

    net = { base: [], out: [], slack: [] };
    const across = Math.round((half * 2) / CELL), slope = Math.hypot(H, DEPTH - TOP);
    sheet(net, across, Math.round(slope / CELL), (u, v) => [-half + u * half * 2, H * (1 - v), TOP + (DEPTH - TOP) * v],
      [0, (DEPTH - TOP) / slope, H / slope]);
    sheet(net, across, 2, (u, v) => [-half + u * half * 2, H, TOP * v], [0, 1, 0]);
    for (const x of [-half, half])
      sheet(net, Math.round(H / CELL), 5, (u, v) => [x, H * u, v * (DEPTH - (DEPTH - TOP) * u)], [Math.sign(x), 0, 0]);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(net.base), 3));
    strings = new THREE.LineSegments(geometry, material);
    strings.frustumCulled = false;
    group.add(frame, strings);
    moved = false;
  }

  /** The ball has hit the string at `at` (in the world), at `speed` metres a second. */
  function strike(at: THREE.Vector3, speed: number) {
    group.updateMatrixWorld();
    hit.copy(at); group.worldToLocal(hit);
    age = 0; force = Math.min(0.2, 0.03 + speed * 0.008);
  }

  const local = new THREE.Vector3();
  /** Ripple from the last hit, and bulge round a ball that is resting against the net. */
  function update(dt: number, ball: THREE.Vector3) {
    if (!strings) return;
    age += dt;
    group.updateMatrixWorld();
    local.copy(ball); group.worldToLocal(local);
    const near = Math.abs(local.x) < built + BALL && local.y < H + BALL && local.z > 0.1 && local.z < DEPTH + BALL;
    const wave = age < 1.6 ? force * Math.exp(-age * 3) * Math.cos(age * 22) : 0;
    if (!near && !wave && !moved) return;
    const position = strings.geometry.attributes.position as THREE.BufferAttribute, p = position.array as Float32Array;
    moved = false;
    for (let i = 0; i < net.slack.length; i++) {
      const x = net.base[i * 3], y = net.base[i * 3 + 1], z = net.base[i * 3 + 2], slack = net.slack[i];
      let by = 0;
      if (wave) by = wave * slack * Math.exp(-((x - hit.x) ** 2 + (y - hit.y) ** 2 + (z - hit.z) ** 2) * 2.2);
      if (near) by += Math.max(0, BALL - Math.hypot(x - local.x, y - local.y, z - local.z)) * Math.min(1, slack * 2);
      if (by) moved = true;
      p[i * 3] = x + net.out[i * 3] * by; p[i * 3 + 1] = y + net.out[i * 3 + 1] * by; p[i * 3 + 2] = z + net.out[i * 3 + 2] * by;
    }
    position.needsUpdate = true;
  }

  return { group, set, strike, update };
}
