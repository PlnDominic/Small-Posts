// Turns MakeHuman's CC0 base mesh into our small, rigged, dressed-by-region people.
//   git clone --depth 1 https://github.com/makehumancommunity/makehuman <dir>
//   node scripts/build-people.mjs <dir>
// Only data files are read (mesh, shape targets, skeleton, weights). All are CC0.
import fs from 'node:fs';
import path from 'node:path';
import { MeshoptSimplifier } from 'meshoptimizer';

const data = path.join(process.argv[2], 'makehuman/data');
const read = (p) => fs.readFileSync(path.join(data, p), 'utf8');

// ---- base mesh ----
const verts = [], groups = {};
let group = '';
for (const line of read('3dobjs/base.obj').split('\n')) {
  const t = line.trim().split(/\s+/);
  if (t[0] === 'v') verts.push([+t[1], +t[2], +t[3]]);
  else if (t[0] === 'g') group = t[1];
  else if (t[0] === 'f') (groups[group] ??= []).push(t.slice(1).map((s) => parseInt(s, 10) - 1));
}
const skeleton = JSON.parse(read('rigs/default.mhskel'));
const weights = JSON.parse(read('rigs/default_weights.mhw')).weights;

const BONES = ['pelvis', 'spine', 'chest', 'neck', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'];
const PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15];
const SOURCE = ['spine05', 'spine04', 'spine02', 'neck01', 'head', 'upperarm01.L', 'lowerarm01.L', 'wrist.L', 'upperarm01.R', 'lowerarm01.R', 'wrist.R', 'upperleg01.L', 'lowerleg01.L', 'foot.L', 'upperleg01.R', 'lowerleg01.R', 'foot.R'];
const anchor = { root: 0, spine03: 1, spine01: 2 };
SOURCE.forEach((n, i) => (anchor[n] = i));
const boneOf = (name) => { while (name && !(name in anchor)) name = skeleton.bones[name]?.parent; return name ? anchor[name] : 0; };

function shape(targets) {
  const p = verts.map((v) => v.slice());
  for (const [file, amount] of targets)
    for (const line of read('targets/macrodetails/' + file).split('\n')) {
      if (!line || line[0] === '#') continue;
      const t = line.trim().split(/\s+/);
      const v = p[+t[0]];
      if (v) for (let k = 0; k < 3; k++) v[k] += +t[k + 1] * amount;
    }
  return p;
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };

// vertex -> up to four (bone, weight)
const baseInfluence = verts.map(() => new Map());
for (const [name, list] of Object.entries(weights)) {
  const b = boneOf(name);
  for (const [v, w] of list) baseInfluence[v].set(b, (baseInfluence[v].get(b) ?? 0) + w);
}

const SKIN = 0, JERSEY = 1, SHORTS = 2, SOCK = 3, BOOT = 4, HAIR = 5, LIPS = 6, EYE = 7, IRIS = 8;
const OFFSET = [0, 0.19, 0.24, 0.05, 0.16, 0.11, 0.01, 0, 0]; // cloth and hair sit off the skin (decimetres)

await MeshoptSimplifier.ready;

/** Ambient occlusion per vertex: how much of the sky above it the body itself hides. */
function occlusion(m) {
  const p = m.position, tri = [];
  for (let i = 0; i < m.index.length; i += 3) {
    const [a, b, c] = [m.index[i], m.index[i + 1], m.index[i + 2]].map((v) => [p[v * 3], p[v * 3 + 1], p[v * 3 + 2]]);
    tri.push({ a, e1: sub(b, a), e2: sub(c, a), mid: [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3] });
  }
  const dirs = Array.from({ length: 24 }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / 24, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
  const REACH = 0.22; // metres
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return m.region.map((_, v) => {
    const n = [m.normal[v * 3], m.normal[v * 3 + 1], m.normal[v * 3 + 2]];
    const o = [p[v * 3] + n[0] * 0.006, p[v * 3 + 1] + n[1] * 0.006, p[v * 3 + 2] + n[2] * 0.006];
    const near = tri.filter((t) => Math.hypot(...sub(t.mid, o)) < REACH + 0.06);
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
        const q = cross(s, t.e1), k = dot(d, q) / det;
        if (k < 0 || u + k > 1) continue;
        const dist = dot(t.e2, q) / det;
        if (dist > 0.004 && dist < REACH) { hit += w * (1 - (dist / REACH) * 0.5); break; }
      }
    }
    return all ? 1 - (hit / all) * 0.75 : 1;
  });
}

const COLLAR = -0.15; // decimetres above the base of the neck

function build(name, targets, female, budget) {
  const pos = shape(targets);
  const influence = baseInfluence.slice();
  const joint = (bone, end = 'head') => {
    const ids = skeleton.joints[skeleton.bones[bone][end]];
    return ids.reduce((s, i) => [s[0] + pos[i][0] / ids.length, s[1] + pos[i][1] / ids.length, s[2] + pos[i][2] / ids.length], [0, 0, 0]);
  };
  const joints = SOURCE.map((n) => joint(n));
  const eyes = [joint('eye.L'), joint('eye.R')];
  const floor = Math.min(...groups.body.flat().map((i) => pos[i][1]));
  const top = Math.max(...groups.body.flat().map((i) => pos[i][1]));
  // a boot over each foot: slices from heel to toe pushed out to one rounded outline, so no toes show
  for (const foot of [13, 16]) {
    const ids = [...new Set(groups.body.flat())].filter((v) => [...influence[v]].sort((a, b) => b[1] - a[1])[0]?.[0] === foot && pos[v][1] < floor + 0.95);
    const back = Math.min(...ids.map((v) => pos[v][2])), front = Math.max(...ids.map((v) => pos[v][2])), N = 8;
    const slices = Array.from({ length: N }, () => []);
    for (const v of ids) slices[Math.min(N - 1, Math.floor(((pos[v][2] - back) / (front - back)) * N))].push(v);
    const outline = slices.map((_, i) => {
      const near = [...(slices[i - 1] ?? []), ...slices[i], ...(slices[i + 1] ?? [])];
      const xs = near.map((v) => pos[v][0]), ys = near.map((v) => pos[v][1]);
      return { x: (Math.min(...xs) + Math.max(...xs)) / 2, w: (Math.max(...xs) - Math.min(...xs)) / 2, top: Math.max(...ys) - floor };
    });
    const ease = (t) => Math.min(1, Math.max(0, t)) ** 2 * (3 - 2 * Math.min(1, Math.max(0, t)));
    for (const v of ids) {
      const u = ((pos[v][2] - back) / (front - back)) * (N - 1), i = Math.min(N - 2, Math.floor(u)), f = u - i;
      const mix = (k) => outline[i][k] * (1 - f) + outline[i + 1][k] * f;
      const toe = ease((u / (N - 1) - 0.72) / 0.28), w = mix('w') * (0.94 - 0.4 * toe * toe), high = Math.max(0.3, mix('top')) * (0.94 - 0.2 * toe);
      const cy = high * 0.42, dx = (pos[v][0] - mix('x')) / w, dy = (pos[v][1] - floor - cy) / (high - cy), d = Math.hypot(dx, dy) || 1;
      const keep = ease((pos[v][1] - floor - 0.6) / 0.35); // the ankle keeps its own shape
      const bx = mix('x') + (dx / d) * w, by = floor + Math.max(0, cy + (dy / d) * (dy > 0 ? high - cy : cy * 1.25));
      pos[v] = [bx * (1 - keep) + pos[v][0] * keep, by * (1 - keep) + pos[v][1] * keep, pos[v][2] - 0.08 * toe * toe];
    }
  }
  const head = joints[4];
  const tris = [];
  for (const f of groups.body) for (let i = 2; i < f.length; i++) tris.push([f[0], f[i - 1], f[i]]);
  const normal = verts.map(() => [0, 0, 0]);
  for (const [a, b, c] of tris) {
    const n = cross(sub(pos[b], pos[a]), sub(pos[c], pos[a]));
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) normal[v][k] += n[k];
  }
  normal.forEach((n, i) => (normal[i] = unit(n)));

  const main = (v) => [...influence[v]].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  const along = (p, a, b) => { const d = sub(joints[b], joints[a]); const r = sub(p, joints[a]); return (r[0] * d[0] + r[1] * d[1] + r[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2); };
  const eyeY = (eyes[0][1] + eyes[1][1]) / 2, eyeZ = eyes[0][2];

  function regionOf(tri) {
    const c = [0, 1, 2].map((k) => (pos[tri[0]][k] + pos[tri[1]][k] + pos[tri[2]][k]) / 3);
    let bone = main(tri[0]);
    // a corner weighted to the thigh can sit on the shin, and the other way round
    if ((bone === 11 || bone === 14) && along(c, bone, bone + 1) > 1) bone++;
    if ((bone === 12 || bone === 15) && along(c, bone, bone + 1) < 0) bone--;
    if ((bone === 2 || bone === 3) && c[1] < joints[3][1] + COLLAR) return JERSEY;
    if (bone === 3 || bone === 4) {
      const y = c[1] - eyeY, z = c[2] - eyeZ, x = Math.abs(c[0]);
      if (y > 0.62 || (y > -0.55 && z < -0.85) || (y > 0.05 && z < -0.4 && x > 0.55)) return HAIR; // close crop
      if (y > 0.22 && y < 0.29 && z > 0.02 && x > 0.17 && x < 0.5) return HAIR; // brows
      if (y < -0.56 && y > -0.86 && z > 0.02 && x < 0.27) return LIPS;
      return SKIN;
    }
    if (bone === 0 || ((bone === 11 || bone === 14) && c[1] > joints[0][1] + 0.35)) return c[1] > joints[0][1] + 0.35 ? JERSEY : SHORTS;
    if (bone === 2) return SKIN; // above the collar
    if (bone === 1) return JERSEY;
    if (bone === 5 || bone === 8) return along(c, bone, bone + 1) < 0.55 ? JERSEY : SKIN; // short sleeves
    if (bone === 11 || bone === 14) return female || along(c, bone, bone + 1) < 0.78 ? SHORTS : SKIN;
    if (bone === 12 || bone === 15) return female ? (along(c, bone, bone + 1) < 0.75 ? SHORTS : SKIN) : along(c, bone, bone + 1) > 0.55 ? SOCK : SKIN;
    if (bone === 13 || bone === 16) return BOOT;
    return SKIN;
  }

  // Cut triangles along the hems, so sleeves, shorts and socks end in clean lines.
  const hem = (bone, level, limbs) => ({ limbs, side: (p) => along(p, bone, bone + 1) - level });
  const cuts = [hem(5, 0.55, [5, 2]), hem(8, 0.55, [8, 2]), ...(female
    ? [hem(12, 0.75, [12, 11]), hem(15, 0.75, [15, 14])]
    : [hem(11, 0.78, [11, 12]), hem(14, 0.78, [14, 15]), hem(12, 0.55, [12, 11]), hem(15, 0.55, [15, 14])])];
  cuts.push({ limbs: [2, 3], side: (p) => p[1] - (joints[3][1] + COLLAR) }); // neckline
  cuts.push({ limbs: [0, 1, 11, 14], side: (p) => p[1] - (joints[0][1] + 0.35) }); // waistband
  let triangles = tris;
  for (const { limbs, side } of cuts) {
    const made = new Map();
    const split = (a, b) => {
      const key = a < b ? a + ',' + b : b + ',' + a;
      if (!made.has(key)) {
        const f = side(pos[a]) / (side(pos[a]) - side(pos[b]));
        const mix = (u, v) => u.map((x, k) => x + (v[k] - x) * f);
        const inf = new Map();
        for (const [bone, w] of influence[a]) inf.set(bone, w * (1 - f));
        for (const [bone, w] of influence[b]) inf.set(bone, (inf.get(bone) ?? 0) + w * f);
        influence[pos.length] = inf; normal[pos.length] = unit(mix(normal[a], normal[b]));
        made.set(key, pos.push(mix(pos[a], pos[b])) - 1);
      }
      return made.get(key);
    };
    triangles = triangles.flatMap((t) => {
      if (!t.every((v) => limbs.includes(main(v)))) return [t];
      const s = t.map((v) => side(pos[v]) > 0);
      if (s[0] === s[1] && s[1] === s[2]) return [t];
      const lone = s[0] === s[1] ? 2 : s[1] === s[2] ? 0 : 1;
      const [a, b, c] = [t[lone], t[(lone + 1) % 3], t[(lone + 2) % 3]];
      const ab = split(a, b), ac = split(a, c);
      return [[a, ab, ac], [ab, b, c], [ab, c, ac]];
    });
  }

  const region = triangles.map(regionOf);
  // Cloth hangs over the muscles instead of following them: smooth everything under a kit,
  // and let shorts and sleeves stand a little loose toward their hems.
  const next = pos.map(() => new Set()), bare = new Set();
  triangles.forEach((t, i) => {
    const cloth = region[i] === JERSEY || region[i] === SHORTS;
    for (let k = 0; k < 3; k++) {
      if (!cloth) bare.add(t[k]);
      next[t[k]].add(t[(k + 1) % 3]); next[t[k]].add(t[(k + 2) % 3]);
    }
  });
  const covered = pos.map((_, v) => v).filter((v) => next[v].size && !bare.has(v));
  for (let pass = 0; pass < 8; pass++) {
    const moved = covered.map((v) => pos[v].map((x, k) => x * 0.4 + ([...next[v]].reduce((s, n) => s + pos[n][k], 0) / next[v].size) * 0.6));
    covered.forEach((v, i) => (pos[v] = moved[i]));
  }
  normal.forEach((n) => n.fill(0));
  for (const [a, b, c] of triangles) {
    const n = cross(sub(pos[b], pos[a]), sub(pos[c], pos[a]));
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) normal[v][k] += n[k];
  }
  normal.forEach((n, i) => (normal[i] = unit(n)));
  const lift = pos.map(() => 0);
  triangles.forEach((t, i) => t.forEach((v) => (lift[v] = Math.max(lift[v], OFFSET[region[i]]))));
  const loose = pos.map(() => 0);
  triangles.forEach((t, i) => {
    if (region[i] !== SHORTS && region[i] !== JERSEY) return;
    for (const v of t) {
      const bone = main(v);
      if (bone === 11 || bone === 14) loose[v] = Math.min(1, Math.max(0, along(pos[v], bone, bone + 1))) * 0.28;
      if (bone === 5 || bone === 8) loose[v] = Math.min(1, Math.max(0, along(pos[v], bone, bone + 1) / 0.55)) * 0.12;
    }
  });
  const skinned = pos.map((_, v) => pos[v].map((x, k) => x + normal[v][k] * (lift[v] + loose[v])));

  const lods = budget.map(([bodyRatio, headRatio]) => {
    const out = { position: [], normal: [], bone: [], weight: [], region: [], index: [] };
    const emit = (p, n, inf, r) => {
      const list = [...inf].sort((a, b) => b[1] - a[1]).slice(0, 4);
      const total = list.reduce((s, x) => s + x[1], 0) || 1;
      out.position.push((p[0] - 0) / 10, (p[1] - floor) / 10, p[2] / 10);
      out.normal.push(...n);
      for (let k = 0; k < 4; k++) { out.bone.push(list[k]?.[0] ?? 0); out.weight.push(list[k] ? list[k][1] / total : 0); }
      out.region.push(r);
      return out.region.length - 1;
    };
    const flat = new Float32Array(skinned.flat());
    for (let r = 0; r <= LIPS; r++) {
      const idx = new Uint32Array(triangles.filter((_, i) => region[i] === r).flat());
      if (!idx.length) continue;
      const fine = r === LIPS || r === HAIR || (r === SKIN);
      const ratio = fine ? headRatio : bodyRatio;
      const [small] = MeshoptSimplifier.simplify(idx, flat, 3, Math.max(36, Math.floor((idx.length * ratio) / 3) * 3), 0.05, ['LockBorder']);
      const map = new Map();
      for (const v of small) {
        if (!map.has(v)) map.set(v, emit(skinned[v], normal[v], influence[v], r));
        out.index.push(map.get(v));
      }
    }
    // eyes: a flattened white ball with a dark iris, fixed to the head
    for (const e of eyes) {
      const headOnly = new Map([[4, 1]]);
      const disc = (radius, z, r) => {
        const c = emit([e[0], e[1], e[2] + z], [0, 0, 1], headOnly, r);
        const ring = [];
        for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; ring.push(emit([e[0] + Math.cos(a) * radius, e[1] + Math.sin(a) * radius * 0.62, e[2] + z - 0.02], unit([Math.cos(a), Math.sin(a), 2]), headOnly, r)); }
        for (let i = 0; i < 8; i++) out.index.push(c, ring[i], ring[(i + 1) % 8]);
      };
      disc(0.12, 0.15, EYE); disc(0.068, 0.17, IRIS);
    }
    return out;
  });

  for (const l of lods) l.ao = occlusion(l);
  return {
    name,
    height: (top - floor) / 10,
    joints: joints.map((j) => [j[0] / 10, (j[1] - floor) / 10, j[2] / 10].map((x) => +x.toFixed(4))),
    head: [head[0] / 10, (top - floor) / 10, head[2] / 10],
    lods,
  };
}

const b64 = (typed) => Buffer.from(typed.buffer).toString('base64');
const pack = (m) => ({
  p: b64(Int16Array.from(m.position, (x) => Math.round(x * 10000))),
  n: b64(Int8Array.from(m.normal, (x) => Math.round(x * 127))),
  b: b64(Uint8Array.from(m.bone)),
  w: b64(Uint8Array.from(m.weight, (x) => Math.round(x * 255))),
  r: b64(Uint8Array.from(m.region)),
  i: b64(Uint16Array.from(m.index)),
  o: b64(Uint8Array.from(m.ao, (x) => Math.round(x * 255))),
});

const shapes = [
  ['player', [['african-male-young.target', 1], ['universal-male-young-maxmuscle-averageweight.target', 0.55]], false, [[0.5, 0.8], [0.09, 0.14]]],
  ['elder', [['african-male-old.target', 1], ['universal-male-old-averagemuscle-maxweight.target', 0.6]], false, [[0.09, 0.14]]],
  ['woman', [['african-female-young.target', 1], ['universal-female-young-averagemuscle-averageweight.target', 1]], true, [[0.12, 0.18]]],
];
const people = shapes.map(([name, targets, female, budget]) => {
  const p = build(name, targets, female, budget);
  p.lods.forEach((l) => console.log(name, 'verts', l.region.length, 'tris', l.index.length / 3, 'height', p.height.toFixed(2)));
  return { ...p, lods: p.lods.map(pack) };
});
fs.writeFileSync(
  new URL('../src/web/three/people-data.ts', import.meta.url),
  `// Generated by scripts/build-people.mjs from MakeHuman's CC0 assets. Do not edit.\nexport const BONE_NAMES = ${JSON.stringify(BONES)} as const;\nexport const BONE_PARENT = ${JSON.stringify(PARENT)};\nexport const SHAPES = ${JSON.stringify(people)};\n`,
);
