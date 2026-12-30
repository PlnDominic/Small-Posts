// Turns recorded motion (CMU Graphics Lab Motion Capture Database, cgspeed BVH conversion)
// into the compact clips the game plays. CMU: free for research and commercial use.
//   git clone https://github.com/una-dinosauria/cmu-mocap
//   node scripts/build-motion.mjs cmu-mocap/data
import { readFileSync, writeFileSync } from 'node:fs';

const dir = process.argv[2];
const sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b) => a.map((v, i) => v + b[i]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(...a);
const norm = (a) => a.map((v) => v / (len(a) || 1)), scale = (a, k) => a.map((v) => v * k);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mul = (a, b) => a.map((row) => [0, 1, 2].map((j) => row[0] * b[0][j] + row[1] * b[1][j] + row[2] * b[2][j]));
const apply = (m, v) => m.map((r) => dot(r, v));
function rot(axis, deg) {
  const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180);
  return axis === 'X' ? [[1, 0, 0], [0, c, -s], [0, s, c]] : axis === 'Y' ? [[c, 0, s], [0, 1, 0], [-s, 0, c]] : [[c, -s, 0], [s, c, 0], [0, 0, 1]];
}

/** World joint positions for every frame. */
function read(file) {
  const [head, motion] = readFileSync(`${dir}/${file}`, 'utf8').split('MOTION');
  const joints = [], stack = [];
  let last = null;
  for (const line of head.split('\n')) {
    const [word, ...rest] = line.trim().split(/\s+/);
    if (word === 'ROOT' || word === 'JOINT' || word === 'End') {
      last = { name: word === 'End' ? `${stack.at(-1).name}End` : rest[0], parent: stack.at(-1), channels: [] };
      joints.push(last);
    } else if (word === '{') stack.push(last);
    else if (word === '}') stack.pop();
    else if (word === 'OFFSET') stack.at(-1).offset = rest.map(Number);
    else if (word === 'CHANNELS') stack.at(-1).channels = rest.slice(1);
  }
  const lines = motion.trim().split('\n'), rate = 1 / Number(lines[1].split(':')[1]);
  const frames = lines.slice(3).map((line) => { // frame 0 of these files is a T pose
    const v = line.trim().split(/\s+/).map(Number), at = {};
    let k = 0;
    for (const j of joints) {
      let m = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], t = [0, 0, 0];
      for (const c of j.channels) {
        const value = v[k++];
        if (c.endsWith('position')) t['XYZ'.indexOf(c[0])] = value;
        else m = mul(m, rot(c[0], value));
      }
      const up = j.parent && at[j.parent.name];
      j.world = up ? { p: add(up.p, apply(up.m, j.offset)), m: mul(up.m, m) } : { p: t, m };
      at[j.name] = j.world;
    }
    return Object.fromEntries(Object.entries(at).map(([n, w]) => [n, w.p]));
  });
  return { rate, frames };
}

// the order people.ts applies them in
const SEGMENTS = [
  ['LeftUpLeg', 'LeftLeg'], ['LeftLeg', 'LeftFoot'], ['LeftFoot', 'LeftToeBase'],
  ['RightUpLeg', 'RightLeg'], ['RightLeg', 'RightFoot'], ['RightFoot', 'RightToeBase'],
  ['LeftArm', 'LeftForeArm'], ['LeftForeArm', 'LeftHand'], ['RightArm', 'RightForeArm'], ['RightForeArm', 'RightHand'],
  ['Hips', 'Spine'], ['Spine', 'Neck'], ['Neck1', 'Head'],
];
const UP = [0, 1, 0];
const flat = (v) => norm([v[0], 0, v[2]]);
const forward = (f) => flat(cross(sub(f.LeftUpLeg, f.RightUpLeg), UP));
const legLength = (f) => len(sub(f.LeftLeg, f.LeftUpLeg)) + len(sub(f.LeftFoot, f.LeftLeg));
const OUR_LEG = 0.84; // metres, hip to ankle on the game's player

/** One frame seen from the body: x to their left, y up, z the way they face (`fwd`). */
function sample(f, fwd, floor) {
  const left = cross(UP, fwd), body = (v) => [dot(v, left), v[1], dot(v, fwd)];
  const d = SEGMENTS.map(([a, b]) => norm(body(sub(f[b], f[a]))));
  // pelvis: its own up and side, so falls and leans come through
  const up = norm(body(sub(f.Spine, f.Hips))), side = body(sub(f.LeftUpLeg, f.RightUpLeg));
  const x = norm(sub(side, scale(up, dot(side, up))));
  const shoulders = body(sub(f.LeftArm, f.RightArm));
  return { d, x, up, twist: Math.atan2(-shoulders[2], shoulders[0]) - Math.atan2(-side[2], side[0]), h: ((f.Hips[1] - floor) * OUR_LEG) / legLength(f) };
}

const lerp = (a, b, t) => a + (b - a) * t;
const frameAt = (frames, x) => {
  const i = Math.max(0, Math.min(frames.length - 2, Math.floor(x))), t = Math.max(0, Math.min(1, x - i));
  return Object.fromEntries(Object.keys(frames[i]).map((k) => [k, frames[i][k].map((v, j) => lerp(v, frames[i + 1][k][j], t))]));
};
const floorOf = (frames) => Math.min(...frames.map((f) => Math.min(f.LeftFoot[1], f.RightFoot[1])));

/** One stride of a looping gait, from the left foot reaching furthest forward. */
function gait(file, count = 24) {
  const { rate, frames } = read(file);
  const reach = frames.map((f) => dot(sub(f.LeftFoot, f.Hips), forward(f)));
  const peaks = [];
  const gap = Math.round(rate * 0.3);
  for (let i = 1; i < reach.length - 1; i++) {
    const near = reach.slice(Math.max(0, i - gap), i + gap);
    if (reach[i] === Math.max(...near) && reach[i] > 0 && (!peaks.length || i - peaks.at(-1) > gap)) peaks.push(i);
  }
  const k = Math.max(0, Math.floor((peaks.length - 2) / 2)), from = peaks[k], to = peaks[k + 1];
  if (to === undefined) throw new Error(`no full stride in ${file}`);
  const travel = sub(frames[to].Hips, frames[from].Hips), fwd = flat(travel), floor = floorOf(frames.slice(from, to));
  const out = Array.from({ length: count }, (_, i) => sample(frameAt(frames, from + ((to - from) * i) / count), forward(frameAt(frames, from + ((to - from) * i) / count)), floor));
  close(out, 4);
  return { frames: out, stride: (Math.hypot(travel[0], travel[2]) * OUR_LEG) / legLength(frames[0]), seconds: (to - from) / rate };
}

/** Ease the last frames of a loop into the first. */
function close(out, n) {
  const start = structuredClone(out[0]);
  for (let i = 0; i < n; i++) {
    const s = out[out.length - n + i], t = ((i + 1) / (n + 1)) * 0.6;
    s.d = s.d.map((d, j) => norm(d.map((v, c) => lerp(v, start.d[j][c], t))));
    s.h = lerp(s.h, start.h, t); s.twist = lerp(s.twist, start.twist, t);
  }
}

/** A stretch of a one-off action, facing the way the body faced when it began. */
function action(file, from, to, count) {
  const { rate, frames } = read(file);
  const fwd = forward(frames[Math.round(from * rate)]), floor = floorOf(frames);
  return { frames: Array.from({ length: count }, (_, i) => sample(frameAt(frames, (from + ((to - from) * i) / (count - 1)) * rate), fwd, floor)), stride: 0, seconds: to - from };
}

/** An action that travels or turns over: the same, plus where the hips have got to on the ground (x left, z forward). */
function travelled(file, from, to, count) {
  const out = action(file, from, to, count);
  const { rate, frames } = read(file);
  const fwd = forward(frames[Math.round(from * rate)]), left = cross(UP, fwd), k = OUR_LEG / legLength(frames[0]);
  const at = (t) => frameAt(frames, t * rate).Hips, start = at(from);
  out.path = Array.from({ length: count }, (_, i) => { const d = sub(at(from + ((to - from) * i) / (count - 1)), start); return [dot(d, left) * k, dot(d, fwd) * k]; });
  return out;
}

/** When the right foot moves fastest: the moment it meets the ball. */
function contact(file) {
  const { rate, frames } = read(file);
  let best = 0, at = 0;
  for (let i = 4; i < frames.length - 4; i++) {
    const v = len(sub(frames[i + 4].RightFoot, frames[i - 4].RightFoot));
    if (v > best) { best = v; at = i; }
  }
  return at / rate;
}

const boot = contact('010/10_01.bvh');
const clips = {
  idle: (() => { const a = action('040/40_11.bvh', 7, 11, 32); close(a.frames, 8); return a; })(),
  walk: gait('035/35_01.bvh'),
  jog: gait('035/35_17.bvh'),
  // the runs are short takes: use the first one holding a whole stride
  run: ['09_01', '09_02', '09_03', '09_05', '09_06', '09_07', '09_08'].reduce((found, id) => { if (found) return found; try { return gait(`009/${id.slice(-5)}.bvh`); } catch { return null; } }, null),
  // contact falls at 0.6 of the clip, where the renderer lets the ball go
  kick: action('010/10_01.bvh', boot - 0.42, boot + 0.28, 24),
  // after a goal
  cartwheel: travelled('049/49_07.bvh', 0.35, 2.9, 40),
  backflip: travelled('088/88_01.bvh', 0.05, 1.6, 32),
  leap: travelled('049/49_02.bvh', 1.1, 3.6, 36),
};

const n = (v) => Math.round(v * 1000) / 1000;
const pack = (s) => [...s.d.flat(), ...s.x, ...s.up, s.twist, s.h].map(n);
writeFileSync(new URL('../src/web/three/motion-data.ts', import.meta.url), `// Made by scripts/build-motion.mjs from the CMU Graphics Lab Motion Capture Database
// (mocap.cs.cmu.edu), BVH conversion by cgspeed. Free for research and commercial use.
// The database was created with funding from NSF EIA-0196217.
// Each frame: 13 limb directions, pelvis side and up, shoulder twist, hip height.
// The one-off moves also carry their path over the ground: [x, z] in metres for each frame.
export type Clip = 'idle' | 'walk' | 'jog' | 'run' | 'kick' | 'cartwheel' | 'backflip' | 'leap';
export const CLIPS: Record<Clip, { stride: number; seconds: number; frames: number[][]; path?: number[][] }> = ${JSON.stringify(Object.fromEntries(Object.entries(clips).map(([k, c]) => [k, { stride: n(c.stride), seconds: n(c.seconds), frames: c.frames.map(pack), ...(c.path ? { path: c.path.map((p) => p.map(n)) } : {}) }])))};
`);
for (const [k, c] of Object.entries(clips)) console.log(k, 'stride', n(c.stride), 'sec', n(c.seconds), 'hip', n(Math.min(...c.frames.map((f) => f.h))), n(Math.max(...c.frames.map((f) => f.h))));
console.log('contact at', n(boot));
