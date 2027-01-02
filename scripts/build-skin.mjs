// Builds the five inspection players and one close-up test player for the skin test scene from MakeHuman's CC0 data.
//   git clone --depth 1 https://github.com/makehumancommunity/makehuman <dir>
//   node scripts/build-skin.mjs <dir>
// Reads data files only (mesh, shape targets, skeleton, weights); writes public/skin/people.json and people.bin.gz.
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { athlete, FACES } from './athlete.mjs';

const data = path.join(process.argv[2], 'makehuman/data');
const read = (p) => fs.readFileSync(path.join(data, p), 'utf8');

const verts = [], vts = [], groups = {};
let group = '';
for (const line of read('3dobjs/base.obj').split('\n')) {
  const t = line.trim().split(/\s+/);
  if (t[0] === 'v') verts.push([+t[1], +t[2], +t[3]]);
  else if (t[0] === 'vt') vts.push([+t[1], +t[2]]);
  else if (t[0] === 'g') group = t[1];
  else if (t[0] === 'f') (groups[group] ??= []).push(t.slice(1).map((s) => s.split('/').map((x) => parseInt(x, 10) - 1)));
}
const skeleton = JSON.parse(read('rigs/default.mhskel'));
const scene = JSON.parse(fs.readFileSync(new URL('../src/web/skin/scene.json', import.meta.url), 'utf8'));
const weights = JSON.parse(read('rigs/default_weights.mhw')).weights;

const target = (file) => read('targets/' + file + '.target').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.trim().split(/\s+/).map(Number));
function morph(list) {
  const p = verts.map((v) => v.slice());
  for (const [file, amount] of list)
    for (const [i, x, y, z] of target(file)) if (p[i]) { p[i][0] += x * amount; p[i][1] += y * amount; p[i][2] += z * amount; }
  return p;
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => mul(a, 1 / (Math.hypot(...a) || 1));
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---- the five players: original faces, no real person ----
const both = (n, a) => [[n.replace('?', 'l'), a], [n.replace('?', 'r'), a]];
const base = (muscle, weight) => [['macrodetails/african-male-young', 1], ['macrodetails/universal-male-young-maxmuscle-averageweight', muscle], ['macrodetails/universal-male-young-averagemuscle-maxweight', weight]];
const PEOPLE = [
  { id: 'kwame', shape: [...base(0.65, 0.05), ['head/head-square', 0.8], ['chin/chin-width-incr', 0.7], ['chin/chin-bones-incr', 0.6], ...both('cheek/?-cheek-bones-incr', 0.4), ['neck/neck-scale-horiz-incr', 0.5]] },
  { id: 'yaw', shape: [...base(0.45, 0), ['head/head-oval', 0.9], ['chin/chin-height-incr', 0.3], ['chin/chin-width-decr', 0.4], ...both('ears/?-ear-scale-incr', 0.5), ['neck/neck-scale-vert-incr', 0.4]] },
  { id: 'kofi', shape: [...base(0.35, 0.45), ['head/head-round', 1], ['head/head-fat-incr', 0.5], ...both('cheek/?-cheek-volume-incr', 0.35), ['chin/chin-height-decr', 0.4]] },
  { id: 'ebo', strands: { length: 0.034, radius: 0.0036, spacing: 0.0095, droop: 0.12, ridge: 0.28, plies: 2 }, shape: [...base(0.3, 0), ['head/head-rectangular', 0.85], ['chin/chin-prominent-incr', 0.4], ...both('cheek/?-cheek-volume-decr', 0.5), ...both('ears/?-ear-wing-incr', 0.5)] },
  { id: 'kojo', strands: { length: 0.11, radius: 0.0043, spacing: 0.012, droop: 0.42, ridge: 0.12, plies: 3 }, shape: [...base(0.55, 0), ['head/head-diamond', 0.75], ['head/head-invertedtriangular', 0.35], ...both('cheek/?-cheek-bones-incr', 0.9), ...both('cheek/?-cheek-volume-decr', 0.4), ['eyebrows/eyebrows-trans-down', 0.4]].map(([f, a]) => [f, a]) },
];
// the close-up test player: heavier muscle (never slimmed), sleeveless kit, cornrows
PEOPLE.push({ id: 'nii', test: true, sleeveless: true, cornrows: { rows: 15, radius: 0.0056 }, shape: [...base(0.92, 0.1), ['head/head-square', 0.35], ['head/head-oval', 0.4], ['chin/chin-width-incr', 0.35], ['chin/chin-bones-incr', 0.4], ...both('cheek/?-cheek-bones-incr', 0.55), ...both('cheek/?-cheek-volume-decr', 0.25), ['neck/neck-scale-horiz-incr', 0.8], ['neck/neck-scale-depth-incr', 0.5],
  ...both('armslegs/?-upperarm-muscle-incr', 0.8), ...both('armslegs/?-upperarm-shoulder-muscle-incr', 0.8), ...both('armslegs/?-lowerarm-muscle-incr', 0.6),
  ['torso/torso-vshape-incr', 0.55], ['torso/torso-muscle-pectoral-incr', 0.8], ['torso/torso-muscle-dorsi-incr', 0.6], ['measure/measure-shoulder-dist-incr', 0.35], ['mouth/mouth-angles-up', -0.5], ['mouth/mouth-cupidsbow-incr', -0.5]] });
// MakeHuman's starting face reads far too full in the mouth, tall in the forehead and sleepy in the eyes.
// Each player gets his own amounts, so that no two mouths or pairs of eyes match.
const FIT = {
  //       mouth: back, wider, thinner, upper, lower | head: forehead, height | eyes: open, size, apart
  kwame: { nose: { 'scale-horiz-incr': 1.7, 'flaring-incr': 1.3, 'width3-incr': 1.2, 'volume-incr': 0.4 }, mouth: [0.3, 0.45, 0.2, 0.35, 0.55], head: [0.55, 0.3], eyes: [0.65, 0.1, 0] },
  yaw: { nose: { 'scale-horiz-decr': 0.9, 'scale-vert-incr': 1.6, 'curve-convex': 1.2, 'width2-decr': 1 }, mouth: [0.35, 0.45, 0.25, 0.3, 0.3], head: [0.6, 0.45], eyes: [0.9, 0.25, -0.2] },
  kofi: { nose: { 'scale-vert-decr': 1.3, 'scale-horiz-incr': 1, 'point-up': 1.5, 'curve-concave': 1.2, 'hump-decr': 1 }, mouth: [0.25, 0.3, 0.1, 0.2, 0.4], head: [0.4, 0.15], eyes: [0.5, 0, 0.25] },
  ebo: { nose: { 'hump-incr': 2, 'scale-depth-incr': 1.1, 'width1-decr': 1.6, 'width2-decr': 1, 'point-down': 0.35, 'flaring-decr': 1 }, mouth: [0.35, 0.5, 0.2, 0.25, 0.35], head: [0.75, 0.55], eyes: [0.75, -0.05, 0.1] },
  kojo: { nose: { 'greek-incr': 1.8, 'nostrils-width-incr': 1.2, 'width2-incr': 1, 'base-down': 1.4, 'scale-depth-decr': 0.35 }, mouth: [0.4, 0.4, 0.2, 0.35, 0.65], head: [0.5, 0.3], eyes: [0.8, 0.2, -0.1] },
  nii: { nose: { 'scale-horiz-incr': 1.1, 'flaring-incr': 0.7, 'width2-incr': 0.6, 'scale-vert-incr': 0.4 }, mouth: [0.4, 0.25, 0, 0.1, 0.2], head: [0.6, 0.35], eyes: [0.25, 0, 0] },
};
for (const p of PEOPLE) {
  for (const [shape, amount] of Object.entries(FIT[p.id].nose)) p.shape.push(['nose/nose-' + shape, amount * 0.55]);
  const { mouth: [back, wide, thin, upper, lower], head: [brow, tall], eyes: [open, size, apart] } = FIT[p.id];
  p.shape.push(['mouth/mouth-scale-depth-decr', 0.45], ['mouth/mouth-trans-backward', back], ['mouth/mouth-scale-horiz-incr', wide + 0.4], ['mouth/mouth-upperlip-width-incr', wide], ['mouth/mouth-lowerlip-width-incr', wide + 0.2], ['mouth/mouth-cupidsbow-incr', 0.8], ['mouth/mouth-angles-up', 1.3], ['mouth/mouth-scale-vert-decr', thin],
    ['mouth/mouth-upperlip-volume-decr', upper], ['mouth/mouth-lowerlip-volume-decr', lower], ['forehead/forehead-scale-vert-decr', brow], ['head/head-scale-vert-decr', tall],
    ...both('eyes/?-eye-height2-incr', open), ...both('eyes/?-eye-height1-incr', open * 0.5), ...both('eyes/?-eye-height3-incr', open * 0.4),
    ...both(size < 0 ? 'eyes/?-eye-scale-decr' : 'eyes/?-eye-scale-incr', Math.abs(size)), ...both(apart < 0 ? 'eyes/?-eye-trans-in' : 'eyes/?-eye-trans-out', Math.abs(apart)));
}
for (const p of PEOPLE) if (p.test) p.shape.push(...both('expression/units/african/eye-?-closure', 0.06).map(([f, a]) => [f.replace('eye-l-', 'eye-left-').replace('eye-r-', 'eye-right-'), a]));
for (const p of PEOPLE) p.shape = p.shape.filter(([f]) => { const ok = fs.existsSync(path.join(data, 'targets', f + '.target')); if (!ok) console.log('missing target', f); return ok; });

const joint = (pos, bone, end = 'head') => {
  const ids = skeleton.joints[skeleton.bones[bone][end]];
  return ids.reduce((s, i) => add(s, mul(pos[i], 1 / ids.length)), [0, 0, 0]);
};

// ---- per-vertex skin weights, grouped ----
const main = verts.map(() => ['', 0]);
for (const [name, list] of Object.entries(weights)) for (const [v, w] of list) if (w > main[v][1]) main[v] = [name, w];
const under = (name, root) => { while (name) { if (name === root) return true; name = skeleton.bones[name]?.parent; } return false; };
const armWeight = (side) => {
  const w = verts.map(() => 0), all = verts.map(() => 0);
  for (const [name, list] of Object.entries(weights)) {
    const is = under(name, 'upperarm01.' + side);
    for (const [v, x] of list) { all[v] += x; if (is) w[v] += x; }
  }
  return w.map((x, i) => (all[i] ? x / all[i] : 0));
};
const ARMS = { L: armWeight('L'), R: armWeight('R') };

/** Let the arms hang a little, out of the A pose. */
function relax(pos) {
  const out = pos.map((v) => v.slice());
  for (const side of ['L', 'R']) {
    const s = joint(pos, 'upperarm01.' + side), h = joint(pos, 'wrist.' + side);
    const now = Math.atan2(h[1] - s[1], Math.abs(h[0] - s[0])), want = -1.36;
    const turn = (want - now) * (side === 'L' ? 1 : -1) * Math.sign(h[0] - s[0]) * (side === 'L' ? 1 : -1);
    for (let i = 0; i < out.length; i++) {
      const a = turn * ARMS[side][i];
      if (!a) continue;
      const x = out[i][0] - s[0], y = out[i][1] - s[1], c = Math.cos(a), n = Math.sin(a);
      out[i][0] = s[0] + x * c - y * n; out[i][1] = s[1] + x * n + y * c;
    }
  }
  return out;
}

// ---- faces kept in the render mesh ----
const PARTS = [['body', 0], ['helper-l-eye', 1], ['helper-r-eye', 1], ['helper-l-eyelashes-1', 2], ['helper-l-eyelashes-2', 2], ['helper-r-eyelashes-1', 2], ['helper-r-eyelashes-2', 2]];
let faces = [];
for (const [g, part] of PARTS) for (const f of groups[g] ?? []) faces.push({ v: f.map((c) => c[0]), t: f.map((c) => c[1] ?? 0), part });

// ---- masks, from where each MakeHuman shape target moves the mesh ----
const neutral = morph(base(0.45, 0));
const reach = (files) => {
  const m = verts.map(() => 0);
  for (const f of files) {
    const t = target(f), top = Math.max(...t.map(([, x, y, z]) => Math.hypot(x, y, z)));
    for (const [i, x, y, z] of t) if (i < m.length) m[i] = Math.max(m[i], Math.hypot(x, y, z) / top);
  }
  return m;
};
const lr = (n) => [n.replace('?', 'l'), n.replace('?', 'r')];
const R = {
  upper: reach(['mouth/mouth-upperlip-volume-incr', 'mouth/mouth-upperlip-height-incr']),
  lower: reach(['mouth/mouth-lowerlip-volume-incr', 'mouth/mouth-lowerlip-height-incr']),
  nose: reach(['nose/nose-volume-incr', 'nose/nose-point-width-incr']),
  cheek: reach(lr('cheek/?-cheek-volume-incr')),
  ear: reach(lr('ears/?-ear-scale-incr')),
  bag: reach(lr('eyes/?-eye-bag-incr')),
};
const eyeL = joint(neutral, 'eye.L'), eyeR = joint(neutral, 'eye.R');
const eyeY = (eyeL[1] + eyeR[1]) / 2, eyeZ = eyeL[2], eyeX = Math.abs(eyeL[0]);
const neckJoint = joint(neutral, 'neck01'), headJoint = joint(neutral, 'head');
const floor = Math.min(...groups.body.flat().map((c) => neutral[c[0]][1]));
const along = (p, a, b) => { const d = sub(joint(neutral, b), joint(neutral, a)); return dot(sub(p, joint(neutral, a)), d) / dot(d, d); };
const lipMid = (() => { let y = 0, z = 0, n = 0; R.upper.forEach((w, i) => { if (w > 0.6) { y += neutral[i][1]; z += neutral[i][2]; n++; } }); R.lower.forEach((w, i) => { if (w > 0.6) { y += neutral[i][1]; z += neutral[i][2]; n++; } }); return [0, y / n, z / n]; })();
const noseTip = groups.body.flat().map((c) => neutral[c[0]]).filter((p) => Math.abs(p[0]) < 0.05 && p[1] < eyeY && p[1] > lipMid[1]).sort((a, b) => b[2] - a[2])[0];
console.log('eye', eyeY.toFixed(2), eyeX.toFixed(2), eyeZ.toFixed(2), 'lip', lipMid.map((x) => x.toFixed(2)), 'nose', noseTip.map((x) => x.toFixed(2)), 'neck', neckJoint[1].toFixed(2), 'floor', floor.toFixed(2));

/** 16 numbers per vertex: lips nose cheek forehead | ear underEye brow scalp | beard mustache goatee neck | jersey shorts sock boot */
const masks = verts.map((_, i) => {
  const p = neutral[i], bone = main[i][0];
  const x = Math.abs(p[0]), y = p[1] - eyeY, z = p[2] - eyeZ; // decimetres from the eyes
  const headish = under(bone, 'head') || (under(bone, 'neck01') && p[1] > neckJoint[1] + 0.25);
  const lips = headish ? smooth(0.22, 0.5, Math.max(R.upper[i], R.lower[i])) * smooth(noseTip[2] - 0.75, noseTip[2] - 0.45, p[2]) : 0;
  const nose = R.nose[i];
  const cheek = R.cheek[i];
  const ear = smooth(0.12, 0.4, R.ear[i]);
  const forehead = headish ? smooth(0.25, 0.45, y) * smooth(1.05, 0.8, y) * smooth(-0.55, -0.15, z) : 0;
  const bag = headish ? R.bag[i] * smooth(0.02, -0.08, y) : 0;
  const browLine = 0.22 + 0.07 * Math.sin(clamp((x - 0.08) / 0.5) * Math.PI) - 0.05 * smooth(0.45, 0.6, x);
  const brow = headish ? smooth(0.048, 0.006, Math.abs(y - browLine)) * smooth(0.07, 0.14, x) * smooth(0.66, 0.52, x) * smooth(-0.3, -0.05, z) : 0;
  const hairline = 0.66 + 0.1 * smooth(0.2, 0.55, x) - 0.18 * smooth(0.55, 0.68, x);
  const scalp = headish ? Math.max(
    smooth(hairline - 0.06, hairline + 0.06, y),
    smooth(-0.95, -1.1, z) * smooth(-0.62, -0.45, y),
    smooth(-0.3, -0.45, z) * smooth(0.02, 0.14, y) * smooth(0.55, 0.62, x),
  ) * (1 - ear) : 0;
  const below = p[1] - lipMid[1], depth = p[2] - noseTip[2];
  const jaw = headish ? smooth(0.14, -0.22, below + 0.5 * smooth(0.25, 0.75, x) * -1) * smooth(-1.3, -0.65, below) * smooth(-2.1, -1.15, depth) * (1 - lips) : 0;
  const mustache = headish ? smooth(0.04, 0.1, below) * smooth(noseTip[1] - lipMid[1] - 0.05, noseTip[1] - lipMid[1] - 0.12, below) * smooth(0.38, 0.2, x) * smooth(-0.8, -0.45, depth) * (1 - smooth(0.55, 0.85, Math.max(R.upper[i], R.lower[i]))) : 0;
  const goatee = headish ? smooth(-0.08, -0.16, below) * smooth(-0.85, -0.65, below) * smooth(0.34, 0.24, x) * smooth(-0.9, -0.6, depth) * (1 - lips) : 0;
  const neck = under(bone, 'neck01') && !under(bone, 'head') ? 1 : 0;
  // kit: 0.5 is the hem, so the edge stays a clean line however the triangles fall
  const edge = (d) => clamp(0.5 + d * 1.6);
  let jersey = 0, shorts = 0, sock = 0, boot = 0;
  const collar = neckJoint[1] - 0.05 - 0.22 * smooth(0.45, 0.0, x) * smooth(headJoint[2] - 0.2, headJoint[2] + 0.4, p[2]);
  const waist = joint(neutral, 'spine05')[1] + 0.35;
  if (/upperarm|lowerarm|wrist|finger|metacarpal/.test(bone)) { const side = bone.slice(-1); if (/upperarm|clavicle|shoulder/.test(bone)) jersey = edge((0.55 - along(p, 'upperarm01.' + side, 'lowerarm01.' + side)) * 3); }
  else if (/upperleg/.test(bone)) { const side = bone.slice(-1); shorts = edge((0.8 - along(p, 'upperleg01.' + side, 'lowerleg01.' + side)) * 4); }
  else if (/lowerleg/.test(bone)) { const side = bone.slice(-1); sock = edge((along(p, 'lowerleg01.' + side, 'foot.' + side) - 0.5) * 4); }
  else if (/foot|toe/.test(bone)) boot = 1;
  else if (!headish) { jersey = edge(Math.min(collar - p[1], p[1] - waist)); shorts = edge(waist - p[1]); }
  return [lips, nose, cheek, forehead, ear, bag, brow, scalp, jaw, mustache, goatee, neck, jersey, shorts, sock, boot];
});

/** The same weights with the sleeves off: a deep armhole, a narrow strap and a lower neck. */
function sleeveless() {
  const s = joint(neutral, 'upperarm01.L'), sx = Math.abs(s[0]);
  const collar = neckJoint[1] - 0.05, waist = joint(neutral, 'spine05')[1] + 0.35;
  const edge = (d) => clamp(0.5 + d * 1.6);
  const own = masks.map((m, i) => {
    const out = m.slice(), p = neutral[i], bone = main[i][0], x = Math.abs(p[0]);
    if (under(bone, 'head')) {
      const y = p[1] - eyeY, z = p[2] - eyeZ;
      out[7] = Math.max(out[7], smooth(-0.35, 0.1, y) * smooth(0.0, -0.4, z) * smooth(0.42, 0.6, x) * (1 - out[4]));
      // heavier, flatter brows and a goatee that rounds off under the chin
      const line = 0.215 + 0.035 * Math.sin(clamp((x - 0.08) / 0.5) * Math.PI) - 0.04 * smooth(0.45, 0.6, x);
      out[6] = smooth(0.068, 0.016, Math.abs(y - line)) * smooth(0.06, 0.13, x) * smooth(0.66, 0.5, x) * smooth(-0.3, -0.05, z);
      out[10] *= 1 - smooth(0.1, 0.3, x + 0.3 * smooth(0.25, 0.75, lipMid[1] - p[1]));
    }
    if (out[15] || out[14] || /upperleg|lowerleg/.test(bone) || under(bone, 'head')) return out;
    if (/upperarm|lowerarm|wrist|finger|metacarpal/.test(bone) && x > sx + 0.15) { out[12] = 0; return out; }
    const front = smooth(headJoint[2] - 0.5, headJoint[2] + 0.4, p[2]);
    const neckline = collar - (0.12 + 0.42 * front) * smooth(0.75, 0.0, x);
    const armhole = sx * 0.72 + 0.65 * smooth(s[1] - 0.5, s[1] - 1.5, p[1]) - x;
    if (p[1] > waist - 0.3) out[12] = edge(Math.min(neckline - p[1], p[1] - waist, armhole));
    return out;
  });
  const near = masks.map(() => new Set());
  for (const f of faces) if (f.part === 0) f.v.forEach((a, k) => { const b = f.v[(k + 1) % f.v.length]; near[a].add(b); near[b].add(a); });
  for (let pass = 0; pass < 2; pass++) {
    const was = own.map((m) => m[12]);
    own.forEach((m, i) => { if (near[i].size && neutral[i][1] > joint(neutral, 'spine05')[1] + 1.2) m[12] = was[i] * 0.5 + ([...near[i]].reduce((s, n) => s + was[n], 0) / near[i].size) * 0.5; });
  }
  return own;
}

// ---- Catmull-Clark, one level ----
function subdivide(pos, extra, faces) {
  const facePoint = faces.map((f) => f.v.reduce((s, i) => add(s, mul(pos[i], 1 / f.v.length)), [0, 0, 0]));
  const edges = new Map();
  const key = (a, b) => (a < b ? a * 100000 + b : b * 100000 + a);
  faces.forEach((f, fi) => f.v.forEach((a, k) => {
    const b = f.v[(k + 1) % f.v.length], id = key(a, b);
    (edges.get(id) ?? edges.set(id, { a, b, faces: [] }).get(id)).faces.push(fi);
  }));
  const used = new Set(faces.flatMap((f) => f.v));
  const out = pos.map((p) => p.slice()), ex = extra.map((e) => e.slice());
  const vf = pos.map(() => []), ve = pos.map(() => []);
  faces.forEach((f, fi) => f.v.forEach((v) => vf[v].push(fi)));
  for (const e of edges.values()) { ve[e.a].push(e); ve[e.b].push(e); }
  const mean = (list) => list.reduce((s, p) => add(s, mul(p, 1 / list.length)), [0, 0, 0]);
  for (const v of used) {
    const n = vf[v].length, open = ve[v].filter((e) => e.faces.length === 1);
    if (open.length) { out[v] = add(mul(pos[v], 0.75), mul(mean(open.map((e) => pos[e.a === v ? e.b : e.a])), 0.25)); continue; }
    const F = mean(vf[v].map((i) => facePoint[i])), E = mean(ve[v].map((e) => mul(add(pos[e.a], pos[e.b]), 0.5)));
    out[v] = mul(add(add(F, mul(E, 2)), mul(pos[v], n - 3)), 1 / n);
  }
  const mix = (ids) => extra[0].map((_, k) => ids.reduce((s, i) => s + extra[i][k], 0) / ids.length);
  for (const e of edges.values()) {
    const p = e.faces.length === 2 ? mean([pos[e.a], pos[e.b], facePoint[e.faces[0]], facePoint[e.faces[1]]]) : mean([pos[e.a], pos[e.b]]);
    e.id = out.push(p) - 1; ex.push(mix([e.a, e.b]));
  }
  const fid = faces.map((f, fi) => { ex.push(mix(f.v)); return out.push(facePoint[fi]) - 1; });
  const next = [];
  faces.forEach((f, fi) => {
    const n = f.v.length;
    const em = f.v.map((a, k) => edges.get(key(a, f.v[(k + 1) % n])).id);
    const tm = f.t.map((a, k) => [0, 1].map((c) => (vts[a][c] + vts[f.t[(k + 1) % n]][c]) / 2));
    const tc = [0, 1].map((c) => f.t.reduce((s, a) => s + vts[a][c] / n, 0));
    for (let k = 0; k < n; k++) {
      const h = (k + n - 1) % n;
      next.push({ v: [f.v[k], em[k], fid[fi], em[h]], uv: [vts[f.t[k]], tm[k], tc, tm[h]], part: f.part });
    }
  });
  return { pos: out, extra: ex, faces: next };
}

/** Render vertices (split at UV seams) and triangles. */
function flatten(faces) {
  const seen = new Map(), vert = [], uv = [], index = [[], [], []];
  for (const f of faces) {
    const ids = f.v.map((v, k) => {
      const t = f.uv ? f.uv[k] : vts[f.t[k]];
      const id = v + ':' + t[0].toFixed(5) + ':' + t[1].toFixed(5);
      if (!seen.has(id)) { seen.set(id, vert.length); vert.push(v); uv.push(t); }
      return seen.get(id);
    });
    for (let k = 2; k < ids.length; k++) index[f.part].push(ids[0], ids[k - 1], ids[k]);
  }
  return { vert, uv, index };
}

/** How much of the sky each vertex can see past the body itself. */
function occlusion(pos, normal, tris, ids) {
  const cell = 0.6, grid = new Map(), k = (x, y, z) => `${x},${y},${z}`;
  const T = [];
  for (let i = 0; i < tris.length; i += 3) {
    const [a, b, c] = [pos[tris[i]], pos[tris[i + 1]], pos[tris[i + 2]]];
    const t = { a, e1: sub(b, a), e2: sub(c, a) };
    const m = mul(add(add(a, b), c), 1 / 3), id = k(...m.map((x) => Math.floor(x / cell)));
    (grid.get(id) ?? grid.set(id, []).get(id)).push(t);
  }
  const dirs = Array.from({ length: 48 }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / 48, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
  const REACH = 0.9;
  return ids.map((v) => {
    const n = normal[v], o = add(pos[v], mul(n, 0.025));
    const c = o.map((x) => Math.floor(x / cell)), near = [];
    for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) for (let z = -2; z <= 2; z++) { const l = grid.get(k(c[0] + x, c[1] + y, c[2] + z)); if (l) near.push(...l); }
    let hit = 0, all = 0;
    for (const d of dirs) {
      const w = dot(d, n);
      if (w <= 0.1) continue;
      all += w;
      for (const t of near) {
        const h = cross(d, t.e2), det = dot(t.e1, h);
        if (Math.abs(det) < 1e-9) continue;
        const s = sub(o, t.a), u = dot(s, h) / det;
        if (u < 0 || u > 1) continue;
        const q = cross(s, t.e1), g = dot(d, q) / det;
        if (g < 0 || u + g > 1) continue;
        const dist = dot(t.e2, q) / det;
        if (dist > 0.01 && dist < REACH) { hit += w * (1 - (dist / REACH) * 0.6); break; }
      }
    }
    return all ? 1 - hit / all : 1;
  });
}
const normals = (pos, tris) => {
  const n = pos.map(() => [0, 0, 0]);
  for (let i = 0; i < tris.length; i += 3) {
    const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]];
    const f = cross(sub(pos[b], pos[a]), sub(pos[c], pos[a]));
    for (const v of [a, b, c]) n[v] = add(n[v], f);
  }
  return n.map(unit);
};

/** Twists, locks and braids: tubes grown from seeds spread over the scalp. */
function strands(mesh, normal, f0, o, seed, top) {
  let n = seed * 977 + 13;
  const rand = () => (n = (n * 16807) % 2147483647) / 2147483647;
  const seeds = [], out = { position: [], normal: [], along: [], index: [] };
  const spots = mesh.pos.map((_, v) => v).filter((v) => {
    if ((mesh.extra[v]?.[7] ?? 0) <= 0.93) return false;
    const p = M(mesh.pos[v], f0);
    return p[1] > top - 0.075 || (p[2] < -0.02 && p[1] > top - 0.125);
  });
  for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; }
  for (const v of spots) {
    const p = M(mesh.pos[v], f0);
    if (seeds.every((q) => Math.hypot(...sub(p, q.p)) > o.spacing)) seeds.push({ p, n: normal[v] });
  }
  const STEPS = 9, SIDES = 7;
  for (const { p, n: nn } of seeds) {
    const length = o.length * (0.75 + rand() * 0.5), phase = rand() * 6.3;
    let at = sub(p, mul(nn, 0.001)), dir = unit(add(nn, [(rand() - 0.5) * 0.5, (rand() - 0.5) * 0.5, (rand() - 0.5) * 0.5 - 0.15]));
    const path = [at];
    for (let i = 1; i <= STEPS; i++) {
      dir = unit(add(dir, [0, -o.droop, -o.droop * 0.15]));
      at = add(at, mul(dir, length / STEPS));
      // keep the lock outside the head
      const rel = sub(at, p), depth = dot(rel, nn);
      if (depth < o.radius * 1.2) at = add(at, mul(nn, o.radius * 1.2 - depth));
      path.push(at);
    }
    const first = out.position.length / 3;
    path.forEach((c, i) => {
      const t = unit(sub(path[Math.min(i + 1, STEPS)], path[Math.max(i - 1, 0)]));
      const a = unit(cross(t, Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), b = cross(t, a);
      for (let k = 0; k < SIDES; k++) {
        const ang = (k / SIDES) * Math.PI * 2;
        const twist = 1 + o.ridge * Math.sin(ang * o.plies + i * 2.3 + phase);
        const r = o.radius * twist * (i === STEPS ? 0.35 : 1 - 0.15 * (i / STEPS));
        const d = add(mul(a, Math.cos(ang)), mul(b, Math.sin(ang)));
        out.position.push(...add(c, mul(d, r))); out.normal.push(...d); out.along.push(i / STEPS);
      }
    });
    for (let i = 0; i < STEPS; i++) for (let k = 0; k < SIDES; k++) {
      const q = first + i * SIDES + k, r = first + i * SIDES + ((k + 1) % SIDES);
      out.index.push(q, r, q + SIDES, r, r + SIDES, q + SIDES);
    }
  }
  console.log('strands', seeds.length);
  return out;
}

/**
 * Cornrows: plaits laid flat from the hairline to the nape, each found on the scalp by looking out
 * from the middle of the head, with bare skin between the rows.
 */
function cornrows(mesh, normal, tris, f0, o) {
  const scalp = (v) => mesh.extra[v]?.[7] ?? 0;
  const T = [];
  for (let i = 0; i < tris.length; i += 3) {
    const ids = [tris[i], tris[i + 1], tris[i + 2]];
    if (ids.every((v) => scalp(v) > 0.4)) T.push({ p: ids.map((v) => M(mesh.pos[v], f0)), n: ids.map((v) => normal[v]), s: ids.map(scalp) });
  }
  const all = T.flatMap((t) => t.p), range = (k) => [Math.min(...all.map((p) => p[k])), Math.max(...all.map((p) => p[k]))];
  const [y0, y1] = range(1), [z0, z1] = range(2);
  const centre = [0, y0 + (y1 - y0) * 0.35, (z0 + z1) / 2];
  const cast = (d) => {
    let best = null;
    for (const t of T) {
      const e1 = sub(t.p[1], t.p[0]), e2 = sub(t.p[2], t.p[0]), h = cross(d, e2), det = dot(e1, h);
      if (Math.abs(det) < 1e-12) continue;
      const s = sub(centre, t.p[0]), u = dot(s, h) / det, q = cross(s, e1), v = dot(d, q) / det, k = dot(e2, q) / det;
      if (u < -1e-4 || v < -1e-4 || u + v > 1.0002 || k <= 0 || (best && k <= best.k)) continue;
      const w = [1 - u - v, u, v];
      best = { k, p: add(centre, mul(d, k)), n: unit([0, 1, 2].map((c) => w.reduce((a, x, j) => a + x * t.n[j][c], 0))), s: w.reduce((a, x, j) => a + x * t.s[j], 0) };
    }
    return best;
  };
  const out = { position: [], normal: [], along: [], index: [] }, SIDES = 8, PITCH = 0.0085;
  const tube = (path) => {
    if (path.length < 6) return;
    const first = out.position.length / 3;
    let run = 0;
    path.forEach((c, i) => {
      if (i) run += Math.hypot(...sub(c.p, path[i - 1].p));
      const t = unit(sub(path[Math.min(i + 1, path.length - 1)].p, path[Math.max(i - 1, 0)].p));
      const side = unit(cross(t, c.n)), up = cross(side, t);
      // a plait starts as a few fine hairs at the hairline and thickens as it is laid
      const end = smooth(0, 16, i) * 0.82 + 0.18, tail = smooth(0, 5, path.length - 1 - i) * 0.55 + 0.45;
      const r = o.radius * end * tail;
      for (let k = 0; k < SIDES; k++) {
        const ang = (k / SIDES) * Math.PI * 2, top = Math.atan2(Math.sin(ang - Math.PI / 2), Math.cos(ang - Math.PI / 2));
        // the chevron of a plait: two strands crossing from each side
        const phase = (run / PITCH + Math.abs(top) * 0.5 + (top > 0 ? 0.5 : 0)) * Math.PI;
        const ridge = Math.abs(Math.sin(phase));
        const d = add(mul(side, Math.cos(ang)), mul(up, Math.sin(ang) * 0.8));
        out.position.push(...add(c.p, mul(d, r * (0.74 + 0.36 * ridge))));
        out.normal.push(...unit(add(d, mul(t, -Math.cos(phase) * Math.sign(Math.sin(phase)) * 0.55))));
        out.along.push(0.08 + 0.55 * ridge);
      }
    });
    for (let i = 0; i < path.length - 1; i++) for (let k = 0; k < SIDES; k++) {
      const q = first + i * SIDES + k, r = first + i * SIDES + ((k + 1) % SIDES);
      out.index.push(q, r, q + SIDES, r, r + SIDES, q + SIDES);
    }
  };
  for (let row = 0; row < o.rows; row++) {
    const phi = -1.25 + (2.5 * row) / (o.rows - 1);
    let path = [];
    for (let t = 0.25; t < 3.75; t += 0.028) {
      const hit = cast([Math.sin(phi), Math.cos(phi) * Math.sin(t), Math.cos(phi) * Math.cos(t)]);
      if (hit && hit.s > 0.6) path.push({ p: add(hit.p, mul(hit.n, o.radius * 0.45 * (path.length < 16 ? 0.25 + path.length * 0.047 : 1))), n: hit.n });
      else { tube(path); path = []; }
    }
    tube(path);
  }
  console.log('cornrow triangles', out.index.length / 3);
  return out;
}

/**
 * A boot over each foot: every slice from heel to toe is pushed out to one rounded outline with a
 * flat sole, so the toes and the gaps between them are gone.
 */
function boots(pos) {
  const ground = Math.min(...groups.body.flat().map((c) => pos[c[0]][1]));
  for (const side of [1, -1]) {
    const ids = pos.map((_, v) => v).filter((v) => masks[v][15] > 0.5 && pos[v][0] * side > 0 && pos[v][1] < ground + 0.95);
    if (!ids.length) continue;
    const range = (k) => [Math.min(...ids.map((v) => pos[v][k])), Math.max(...ids.map((v) => pos[v][k]))];
    const [back, front] = range(2), N = 12, slices = Array.from({ length: N }, () => []);
    const at = (v) => Math.min(N - 1, Math.floor(((pos[v][2] - back) / (front - back)) * N));
    for (const v of ids) slices[at(v)].push(v);
    const shape = slices.map((list, i) => {
      const near = [...list, ...(slices[i - 1] ?? []), ...(slices[i + 1] ?? [])];
      const xs = near.map((v) => pos[v][0]), ys = near.map((v) => pos[v][1]);
      return { x: (Math.min(...xs) + Math.max(...xs)) / 2, w: (Math.max(...xs) - Math.min(...xs)) / 2, top: Math.max(...ys) - ground };
    });
    for (const v of ids) {
      const u = clamp((pos[v][2] - back) / (front - back)) * (N - 1), i = Math.min(N - 2, Math.floor(u)), f = u - i;
      const mix = (k) => shape[i][k] * (1 - f) + shape[i + 1][k] * f;
      const toe = smooth(0.72, 1, u / (N - 1)), w = mix('w') * (0.92 - 0.45 * toe * toe), top = Math.max(0.3, mix('top')) * (0.92 - 0.2 * toe);
      const cy = top * 0.42, dx = (pos[v][0] - mix('x')) / w, dy = (pos[v][1] - ground - cy) / (top - cy);
      const d = Math.hypot(dx, dy) || 1, keep = smooth(0.6, 0.95, pos[v][1] - ground); // the ankle keeps its own shape
      const bx = mix('x') + (dx / d) * w, by = ground + Math.max(0, cy + (dy / d) * (dy > 0 ? top - cy : cy * 1.25));
      pos[v] = [bx * (1 - keep) + pos[v][0] * keep, by * (1 - keep) + pos[v][1] * keep, pos[v][2] - 0.1 * toe * toe];
    }
  }
}

/**
 * MakeHuman's own shapes move a lip by a few millimetres at most, which is not enough here. So the
 * lips are pressed toward the line between them, by each player's own amounts, and eased back.
 */
function lipHeight(pos, [, , , upper, lower]) {
  const weight = R.upper.map((w, i) => Math.max(w, R.lower[i]));
  const core = pos.map((_, v) => v).filter((v) => weight[v] > 0.6);
  const mid = core.reduce((s, v) => s + pos[v][1] / core.length, 0);
  for (let v = 0; v < weight.length; v++) {
    const w = smooth(0.04, 0.55, weight[v]);
    if (!w || Math.abs(pos[v][1] - mid) > 0.3) continue;
    const below = pos[v][1] < mid, k = below ? 0.2 + lower * 0.25 : 0.16 + upper * 0.3;
    pos[v] = [pos[v][0], mid + (pos[v][1] - mid) * (1 - k * w), pos[v][2] - (below ? 0.035 : 0.02) * w];
  }
}

/** Blink, shout, grin and dismay: how far each vertex of the base mesh moves, in MakeHuman's decimetres. */
const EXPRESSIONS = [
  [['eye-left-closure', 1], ['eye-right-closure', 1]],
  [['mouth-open', 0.35], ['eyebrows-left-up', 0.4], ['eyebrows-right-up', 0.4]],
  [['mouth-corner-puller', 1], ['mouth-elevation', 0.35], ['mouth-open', 0.35], ['eye-left-slit', 0.9], ['eye-right-slit', 0.9],
    ['cheek/l-cheek-trans-up', 0.7], ['cheek/r-cheek-trans-up', 0.7], ['cheek/l-cheek-volume-incr', 0.5], ['cheek/r-cheek-volume-incr', 0.5]],
  [['eyebrows-left-inner-up', 1], ['eyebrows-right-inner-up', 1], ['mouth-depression', 0.8]],
].map((list) => {
  const out = {};
  for (const [name, amount] of list)
    for (const [i, x, y, z] of target(name.includes('/') ? name : 'expression/units/african/' + name)) {
      const d = (out[i] ??= [0, 0, 0]);
      d[0] += x * amount; d[1] += y * amount; d[2] += z * amount;
    }
  return out;
});

/**
 * A head for the game's close-ups: the coarse mesh above the collar, measured from the head joint
 * so it sits on the game's own skeleton, the eyes, and the beard as a second surface off the skin.
 */
function gameHead(person, shaped, f0) {
  const cut = scene.people.find((p) => p.id === person.id).cut; // scalp, beard, moustache, goatee
  const origin = M(joint(shaped, 'head'), f0), low = joint(shaped, 'neck01')[1] + 0.2;
  const flat = flatten(loFaces), nrm = normals(shaped, [...flat.index[0], ...flat.index[1]].map((i) => flat.vert[i]));
  const long = (v) => Math.max(masks[v][8] * cut[1], masks[v][10] * cut[3]); // a moustache is thin enough to be paint alone
  const part = (tris, keep, lift, paint) => {
    const seen = new Map(), position = [], normal = [], uv = [], index = [], from = [];
    for (let i = 0; i < tris.length; i += 3) {
      const t = [tris[i], tris[i + 1], tris[i + 2]];
      if (!(paint ? t.some : t.every).call(t, (x) => keep(flat.vert[x]))) continue;
      for (const x of t) {
        if (!seen.has(x)) {
          const v = flat.vert[x], p = M(shaped[v], f0), out = lift(v);
          seen.set(x, position.length / 3);
          for (let k = 0; k < 3; k++) { position.push(p[k] - origin[k] + nrm[v][k] * out); normal.push(nrm[v][k]); }
          uv.push(...(paint ? [paint(v), 0] : flat.uv[x]));
          from.push(v);
        }
        index.push(seen.get(x));
      }
    }
    // how each point moves for each expression, from MakeHuman's own units
    const moves = EXPRESSIONS.map((e) => from.flatMap((v) => (e[v] ? e[v].map((x) => x / 10) : [0, 0, 0])));
    return { position, normal, uv, index, moves };
  };
  // the neck stands a hair proud so that it covers the game figure's own
  const skin = part(flat.index[0], (v) => shaped[v][1] > low, (v) => (shaped[v][1] < low + 0.45 ? 0.0025 : 0));
  const eyes = part(flat.index[1], () => true, () => 0);
  // see-through where the hair is short, so it has no edge
  const beard = part(flat.index[0], (v) => long(v) > 0.0012 && shaped[v][1] > low, (v) => 0.0006 + long(v) * 0.7, (v) => smooth(0.0004, 0.004, long(v)));
  // teeth and tongue, so an open mouth has something in it
  const inside = (names) => {
    const own = flatten(names.flatMap((g) => groups[g].map((f) => ({ v: f.map((c) => c[0]), t: f.map((c) => c[1] ?? 0), part: 0 }))));
    const whole = normals(shaped, own.index[0].map((i) => own.vert[i]));
    const seen = new Map(), position = [], normal = [], uv = [], index = [], from = [];
    for (const x of own.index[0]) {
      if (!seen.has(x)) {
        const v = own.vert[x], p = M(shaped[v], f0);
        seen.set(x, position.length / 3);
        for (let k = 0; k < 3; k++) { position.push(p[k] - origin[k]); normal.push(whole[v][k]); }
        uv.push(0, 0);
        from.push(v);
      }
      index.push(seen.get(x));
    }
    const moves = EXPRESSIONS.map((e) => from.flatMap((v) => (e[v] ? e[v].map((x) => x / 10) : [0, 0, 0])));
    return { position, normal, uv, index, moves };
  };
  const teeth = inside(['helper-upper-teeth', 'helper-lower-teeth']), tongue = inside(['helper-tongue']);
  const bytes = [], sizes = [];
  for (const m of [skin, eyes, beard, teeth, tongue]) {
    sizes.push([m.position.length / 3, m.index.length]);
    for (const a of [Float32Array.from(m.position), Float32Array.from(m.normal), Float32Array.from(m.uv), Uint32Array.from(m.index), ...m.moves.map((x) => Float32Array.from(x))]) bytes.push(Buffer.from(a.buffer));
  }
  const unshaped = morph(person.shape);
  const centre = ['L', 'R'].map((s) => { const c = M(joint(unshaped, 'eye.' + s), f0); return c.map((x, k) => x - origin[k]); });
  const head = Buffer.from(Uint32Array.from(sizes.flat()).buffer);
  fs.writeFileSync(new URL(person.id + '.bin.gz', gameOut), gzipSync(Buffer.concat([head, ...bytes]), { level: 9 }));
  console.log('game head', person.id, sizes.map((s) => s[1] / 3).join('+'), 'triangles', centre.length);
}

/**
 * How each of the game's faces differs from the close-up player's head, on the smoothed mesh, so that
 * anyone in the squad can be seen in the same detail. Subdivision is linear, so the differences can be
 * smoothed by themselves.
 */
function squadFaces(person, shaped, own) {
  const neckY = joint(shaped, 'neck01')[1];
  const flat = flatten(subdivide(shaped, own, loFaces).faces);
  const eyeVerts = ['helper-l-eye', 'helper-r-eye'].map((g) => [...new Set(groups[g].flat().map((c) => c[0]))]);
  const eyes = [], moves = [];
  for (const list of FACES) {
    const d = shaped.map(() => [0, 0, 0]);
    for (const [file, amount] of list) {
      if (!fs.existsSync(path.join(data, 'targets', file + '.target'))) continue;
      for (const [i, x, y, z] of target(file)) {
        if (!d[i]) continue;
        const w = amount * smooth(neckY + 0.2, neckY + 0.65, shaped[i][1]);
        d[i][0] += x * w; d[i][1] += y * w; d[i][2] += z * w;
      }
    }
    eyes.push(eyeVerts.map((ids) => [0, 1, 2].map((k) => +(ids.reduce((s, i) => s + d[i][k], 0) / ids.length / 10).toFixed(4))));
    const fine = subdivide(d, own, loFaces).pos;
    moves.push(flat.vert.map((v) => fine[v].map((x) => Math.round((x / 10) * 10000))));
  }
  const moving = flat.vert.map((_, i) => i).filter((i) => moves.some((m) => m[i].some((x) => x !== 0)));
  const out = Buffer.concat([Buffer.from(Uint32Array.from(moving).buffer), ...moves.map((m) => Buffer.from(Int16Array.from(moving.flatMap((i) => m[i])).buffer))]);
  fs.writeFileSync(new URL('../public/skin/faces.bin.gz', import.meta.url), gzipSync(out, { level: 9 }));
  fs.writeFileSync(new URL('../public/skin/faces.json', import.meta.url), JSON.stringify({ moving: moving.length, eyes }));
  console.log('squad faces', FACES.length, 'moving', moving.length);
}

// ---- write ----
const chunks = [];
let at = 0;
const put = (typed) => {
  const b = Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength);
  const entry = [at, typed.length];
  chunks.push(b); at += b.length;
  if (at % 4) { const pad = 4 - (at % 4); chunks.push(Buffer.alloc(pad)); at += pad; }
  return entry;
};
const M = (p, f0) => [p[0] / 10, (p[1] - f0) / 10, p[2] / 10]; // decimetres to metres, feet on the ground
const ROUND = 10000;
const bytesOf = (flat, extra) => {
  const m = new Uint8Array(flat.vert.length * 16);
  flat.vert.forEach((v, i) => extra[v].forEach((x, k) => (m[i * 16 + k] = Math.round(clamp(x) * 255))));
  return m;
};
const lods = {};
const people = [];
const loFaces = faces;
const gameOut = new URL('../public/faces/', import.meta.url);
fs.mkdirSync(gameOut, { recursive: true });
let hiTopology;
for (const [index, person] of PEOPLE.entries()) {
  const shaped = relax(morph(person.shape));
  const f0 = Math.min(...groups.body.flat().map((c) => shaped[c[0]][1]));
  const unshaped = morph(person.shape);
  // cloth hangs over the muscles, and a boot has no toes
  const near = shaped.map(() => new Set());
  for (const f of loFaces) if (f.part === 0) f.v.forEach((a, k) => { const b = f.v[(k + 1) % f.v.length]; near[a].add(b); near[b].add(a); });
  for (const [column, passes] of [[12, 8], [13, 8], [15, 28]]) {
    const ids = shaped.map((_, v) => v).filter((v) => near[v].size && masks[v][column] > 0.85);
    for (let pass = 0; pass < passes; pass++) {
      const moved = ids.map((v) => shaped[v].map((x, k) => x * 0.4 + ([...near[v]].reduce((s, n) => s + shaped[n][k], 0) / near[v].size) * 0.6));
      ids.forEach((v, i) => (shaped[v] = moved[i]));
    }
  }
  lipHeight(shaped, FIT[person.id].mouth);
  boots(shaped);
  const own = person.sleeveless ? sleeveless() : masks;
  const hi = subdivide(shaped, own, loFaces);
  const out = { id: person.id };
  for (const [name, mesh, fs_] of [['lo', { pos: shaped, extra: own }, loFaces], ['hi', hi, hi.faces]]) {
    const flat = flatten(fs_);
    if (!lods[name]) {
      lods[name] = { count: flat.vert.length, uv: put(Float32Array.from(flat.uv.flat())), source: put(Uint32Array.from(flat.vert)), masks: put(bytesOf(flat, mesh.extra)), body: put(Uint32Array.from(flat.index[0])), eyes: put(Uint32Array.from(flat.index[1])), lashes: put(Uint32Array.from(flat.index[2])) };
    }
    const tris = flat.index[0].map((i) => flat.vert[i]);
    const n = normals(mesh.pos, [...tris, ...flat.index[1].map((i) => flat.vert[i])]);
    const uniq = [...new Set(flat.vert)];
    // occlusion is worked out on the coarse mesh and carried up
    let ao;
    if (name === 'lo') { const a = occlusion(mesh.pos, n, tris, uniq); ao = mesh.pos.map(() => 1); uniq.forEach((v, i) => (ao[v] = a[i])); out.aoLo = ao; }
    else ao = subdivide(shaped, out.aoLo.map((x) => [x]), loFaces).extra.map((e) => e[0]);
    const p = new Int16Array(flat.vert.length * 3), nn = new Int8Array(flat.vert.length * 4), o = new Uint8Array(flat.vert.length);
    flat.vert.forEach((v, i) => {
      const q = M(mesh.pos[v], f0);
      for (let k = 0; k < 3; k++) { p[i * 3 + k] = Math.round(q[k] * ROUND); nn[i * 4 + k] = Math.round(n[v][k] * 127); }
      o[i] = Math.round(clamp(ao[v]) * 255);
    });
    out[name] = { position: put(p), normal: put(nn), ao: put(o) };
    if (person.sleeveless) out[name].masks = put(bytesOf(flat, mesh.extra));
  }
  delete out.aoLo;
  if (person.test) squadFaces(person, shaped, own);
  // the test player is for the inspection page only: the game gets no head from it
  if (!person.test) gameHead(person, shaped, f0);
  if (person.cornrows) {
    const flat = flatten(hi.faces), tris = flat.index[0].map((i) => flat.vert[i]);
    const rows = cornrows(hi, normals(hi.pos, tris), tris, f0, person.cornrows);
    out.strands = { position: put(Float32Array.from(rows.position)), normal: put(Float32Array.from(rows.normal)), along: put(Float32Array.from(rows.along)), index: put(Uint32Array.from(rows.index)) };
  }
  if (person.strands) {
    const flat = flatten(hi.faces);
    const tris = [...flat.index[0], ...flat.index[1]].map((i) => flat.vert[i]);
    const crown = (Math.max(...groups.body.flat().map((c) => shaped[c[0]][1])) - f0) / 10;
    out.strands = strands(hi, normals(hi.pos, tris), f0, person.strands, index, crown);
    out.strands = { position: put(Float32Array.from(out.strands.position)), normal: put(Float32Array.from(out.strands.normal)), along: put(Float32Array.from(out.strands.along)), index: put(Uint32Array.from(out.strands.index)) };
  }
  const eye = (s) => M(joint(unshaped, 'eye.' + s), f0);
  const centre = (g) => { const ids = [...new Set(groups[g].flat().map((c) => c[0]))]; const lo = [0, 1, 2].map((k) => Math.min(...ids.map((i) => shaped[i][k]))), hi_ = [0, 1, 2].map((k) => Math.max(...ids.map((i) => shaped[i][k]))); return { c: M(mul(add(lo, hi_), 0.5), f0), r: (hi_[0] - lo[0]) / 20 }; };
  const tipY = M(noseTip, floor);
  out.eyes = [centre('helper-l-eye'), centre('helper-r-eye')];
  out.head = M(joint(shaped, 'head'), f0);
  out.neck = M(joint(shaped, 'neck01'), f0);
  out.height = (Math.max(...groups.body.flat().map((c) => shaped[c[0]][1])) - f0) / 10;
  out.lip = M(lipMid, floor);
  out.nose = tipY;
  people.push(out);
  console.log(person.id, 'height', out.height.toFixed(2), 'eye', out.eyes[0].c.map((x) => x.toFixed(3)));
}
// the figure that plays the matches, from the close-up player, in the game's own rest pose
{
  const nii = PEOPLE.find((p) => p.id === 'nii');
  await athlete({
    person: nii, relaxed: morph(nii.shape),
    // seen from further off than the test view: the mouth a touch wider and the eyes opened more
    shape: morph([...nii.shape, ['mouth/mouth-scale-horiz-incr', 0.25], ...both('eyes/?-eye-height2-incr', 0.5)]), faces: loFaces, masks: sleeveless(), vts, skeleton, weights, target,
    exists: (f) => fs.existsSync(path.join(data, 'targets', f + '.target')), joint, smooth, clamp, boots, lipHeight, fit: FIT.nii,
    occlusion, normals, expressions: EXPRESSIONS, groups,
  });
}
fs.writeFileSync(new URL('../public/skin/people.json', import.meta.url), JSON.stringify({ scale: 1 / ROUND, lods, people }));
fs.writeFileSync(new URL('../public/skin/people.bin.gz', import.meta.url), gzipSync(Buffer.concat(chunks), { level: 9 }));
console.log('bytes', at);
