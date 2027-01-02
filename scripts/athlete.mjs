// The figure everyone plays as: the close-up player's build, sleeveless kit and painted skin, at a
// weight a phone can animate, on the game's own skeleton. Called from build-skin.mjs, which has the
// MakeHuman data and tools. Writes src/web/three/athlete/figure.json.
import fs from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';

// The same 17 bones, in the same order, as build-people.mjs.
const SOURCE = ['spine05', 'spine04', 'spine02', 'neck01', 'head', 'upperarm01.L', 'lowerarm01.L', 'wrist.L', 'upperarm01.R', 'lowerarm01.R', 'wrist.R', 'upperleg01.L', 'lowerleg01.L', 'foot.L', 'upperleg01.R', 'lowerleg01.R', 'foot.R'];

// One face for each of the game's face names (look.ts FACES), as changes to the close-up player's head.
const both = (n, a) => [[n.replace('?', 'l'), a], [n.replace('?', 'r'), a]];
const head = (n, a) => ['head/head-' + n, a], chin = (n, a) => ['chin/chin-' + n, a], nose = (n, a) => ['nose/nose-' + n, a], mouth = (n, a) => ['mouth/mouth-' + n, a];
const bones = (a) => both(a > 0 ? 'cheek/?-cheek-bones-incr' : 'cheek/?-cheek-bones-decr', Math.abs(a));
const full = (a) => both(a > 0 ? 'cheek/?-cheek-volume-incr' : 'cheek/?-cheek-volume-decr', Math.abs(a));
const eyes = (size, apart) => [...both(size > 0 ? 'eyes/?-eye-scale-incr' : 'eyes/?-eye-scale-decr', Math.abs(size)), ...both(apart > 0 ? 'eyes/?-eye-trans-out' : 'eyes/?-eye-trans-in', Math.abs(apart))];
export const FACES = [
  /* Oval */ [head('oval', 0.5), nose('scale-horiz-decr', 0.3), mouth('lowerlip-volume-incr', 0.2), ...eyes(0.15, 0)],
  /* Round */ [head('round', 0.9), head('fat-incr', 0.4), ...full(0.4), nose('scale-horiz-incr', 0.4), chin('height-decr', 0.4)],
  /* Long */ [head('oval', 0.7), chin('height-incr', 0.8), nose('scale-vert-incr', 0.6), ...full(-0.35), ...eyes(0, -0.2)],
  /* Broad */ [head('square', 0.7), chin('width-incr', 0.8), nose('scale-horiz-incr', 0.8), nose('flaring-incr', 0.6), mouth('scale-horiz-incr', 0.3), ...eyes(-0.1, 0.35)],
  /* Narrow */ [head('rectangular', 0.7), chin('width-decr', 0.7), nose('scale-horiz-decr', 0.8), ...full(-0.4), ...eyes(0.1, -0.35)],
  /* Square */ [head('square', 1), chin('bones-incr', 0.9), chin('width-incr', 0.5), mouth('upperlip-volume-decr', 0.4)],
  /* Diamond */ [head('diamond', 0.9), ...bones(0.9), ...full(-0.35), chin('width-decr', 0.4), nose('hump-incr', 0.6)],
  /* Tapered */ [head('invertedtriangular', 0.7), chin('width-decr', 0.6), nose('point-up', 0.7), mouth('lowerlip-volume-incr', 0.4), ...eyes(0.25, 0)],
  /* Angular */ [head('rectangular', 0.5), ...bones(0.7), chin('prominent-incr', 0.6), nose('hump-incr', 1), nose('width1-decr', 0.6), ...eyes(-0.2, 0)],
  /* Oblong */ [head('rectangular', 1), chin('height-incr', 0.5), nose('scale-vert-incr', 0.9), mouth('scale-horiz-decr', 0.4)],
  /* Soft oval */ [head('oval', 0.9), head('fat-incr', 0.2), ...full(0.2), mouth('upperlip-volume-incr', 0.4), mouth('lowerlip-volume-incr', 0.4), ...eyes(0.3, 0.1)],
  /* Strong jaw */ [head('square', 0.6), chin('bones-incr', 1), chin('prominent-incr', 0.7), chin('height-incr', 0.3), nose('scale-horiz-incr', 0.3)],
  /* Chiselled */ [head('diamond', 0.4), chin('bones-incr', 0.6), ...bones(0.6), ...full(-0.7), nose('scale-horiz-decr', 0.3)],
  /* Heart */ [head('triangular', -0.2), head('invertedtriangular', 0.5), chin('width-decr', 0.3), ...bones(0.4), ...eyes(0.2, 0.2)],
  /* Wide oval */ [head('oval', 0.5), head('round', 0.35), nose('width2-incr', 0.8), mouth('scale-horiz-incr', 0.5), ...eyes(0, 0.5)],
  /* High cheeks */ [head('oval', 0.3), ...bones(1.1), ...full(-0.2), nose('point-down', 0.6), ...eyes(0.15, -0.15)],
  /* Rounded jaw */ [head('round', 0.5), chin('bones-decr', 0.6), chin('width-incr', 0.4), ...full(0.25), nose('curve-concave', 0.8)],
];

export async function athlete(ctx) {
  const { person, shape, relaxed, faces, masks, vts, skeleton, weights, target, exists, joint, smooth, clamp, boots, lipHeight, fit, occlusion, normals, expressions, groups } = ctx;
  await MeshoptSimplifier.ready;
  const pos = shape;
  const floor = Math.min(...groups.body.flat().map((c) => pos[c[0]][1]));
  const joints = SOURCE.map((n) => joint(pos, n));
  const neckY = joints[3][1];

  // vertex -> bone weights, gathered onto the game's bones
  const anchor = { root: 0, spine03: 1, spine01: 2 };
  SOURCE.forEach((n, i) => (anchor[n] = i));
  const boneOf = (name) => { while (name && !(name in anchor)) name = skeleton.bones[name]?.parent; return name ? anchor[name] : 0; };
  const influence = pos.map(() => new Map());
  for (const [name, list] of Object.entries(weights)) { const b = boneOf(name); for (const [v, w] of list) influence[v].set(b, (influence[v].get(b) ?? 0) + w); }

  // cloth hangs over the muscles, a little loose; boots have no toes
  const body = faces.filter((f) => f.part === 0);
  const near = pos.map(() => new Set());
  for (const f of body) f.v.forEach((a, k) => { const b = f.v[(k + 1) % f.v.length]; near[a].add(b); near[b].add(a); });
  // How far inside the vest a point is (decimetres, negative outside): the same cut as sleeveless(),
  // worked out from where the point is, so the collar and armholes are clean curves.
  const vest = (p) => {
    const sh = joints[5], headJoint = joints[4], x = Math.abs(p[0]), y = p[1];
    const collar = neckY - 0.05, waist = joints[0][1] + 0.35;
    const front = smooth(headJoint[2] - 0.5, headJoint[2] + 0.4, p[2]);
    const neckline = collar - (0.12 + 0.42 * front) * smooth(0.75, 0.0, x);
    const armhole = Math.abs(sh[0]) * 0.72 + 0.65 * smooth(sh[1] - 0.5, sh[1] - 1.5, y) - x;
    return y > waist - 0.3 ? Math.min(neckline - y, y - waist, armhole) : -1;
  };
  const inside = pos.map(vest);
  // the vest eases off the muscles from its edge inward: a hard start would leave a ragged ridge
  for (const [weight, passes] of [[(v) => smooth(0.1, 1.1, inside[v]), 6], [(v) => (masks[v][13] > 0.8 ? 1 : 0), 6], [(v) => (masks[v][15] > 0.8 ? 1 : 0), 20]]) {
    const ids = pos.map((_, v) => v).filter((v) => near[v].size && weight(v) > 0);
    for (let p = 0; p < passes; p++) {
      const moved = ids.map((v) => pos[v].map((x, k) => x + (([...near[v]].reduce((s, n) => s + pos[n][k], 0) / near[v].size) - x) * 0.6 * weight(v)));
      ids.forEach((v, i) => (pos[v] = moved[i]));
    }
  }
  lipHeight(pos, fit.mouth);
  boots(pos);

  const tris = [];
  for (const f of body) for (let i = 2; i < f.v.length; i++) tris.push([0, i - 1, i].map((k) => ({ v: f.v[k], uv: vts[f.t[k]] })));
  const flatTris = tris.flatMap((t) => t.map((c) => c.v));
  const nrm = normals(pos, flatTris);
  const used = [...new Set(flatTris)];
  const ao = pos.map(() => 1);
  occlusion(pos, nrm, flatTris, used).forEach((a, i) => (ao[used[i]] = a));

  const headWeight = (v) => smooth(neckY + 0.2, neckY + 0.65, pos[v][1]);
  const deltas = FACES.map((list) => {
    const d = new Map();
    for (const [file, amount] of list) {
      if (!exists(file)) { console.log('missing face target', file); continue; }
      for (const [i, x, y, z] of target(file)) {
        if (!pos[i] || !headWeight(i)) continue;
        const a = d.get(i) ?? [0, 0, 0], w = amount * headWeight(i);
        d.set(i, [a[0] + x * w, a[1] + y * w, a[2] + z * w]);
      }
    }
    return d;
  });

  // every corner carries all it needs, so a hem can be cut through a triangle
  const vertex = (v, uv) => ({
    p: pos[v].slice(), n: nrm[v].slice(), uv: uv.slice(), m: masks[v].slice(), ao: ao[v], inf: new Map(influence[v]),
    faces: deltas.map((d) => d.get(v) ?? [0, 0, 0]),
    moods: expressions.map((e) => (e[v] && headWeight(v) ? e[v] : [0, 0, 0])),
  });
  const verts = [], seen = new Map();
  let list = tris.map((t) => t.map(({ v, uv }) => {
    const key = v + ':' + uv[0].toFixed(5) + ':' + uv[1].toFixed(5);
    if (!seen.has(key)) { seen.set(key, verts.length); verts.push(vertex(v, uv)); }
    return seen.get(key);
  }));
  const mix = (a, b, f) => a.map((x, k) => x + (b[k] - x) * f);
  // not clamped: the cut is placed by it
  for (const v of verts) v.m[12] = 0.5 + vest(v.p) * 1.6;
  // Cut along the hems (0.5 in the kit masks), so sleeves, shorts and socks end in clean lines.
  for (const column of [12, 13, 14]) {
    const made = new Map();
    const side = (i) => verts[i].m[column] - 0.5;
    const split = (a, b) => {
      const key = a < b ? a + ',' + b : b + ',' + a;
      if (!made.has(key)) {
        const A = verts[a], B = verts[b], f = side(a) / (side(a) - side(b));
        const inf = new Map();
        for (const [bone, w] of A.inf) inf.set(bone, w * (1 - f));
        for (const [bone, w] of B.inf) inf.set(bone, (inf.get(bone) ?? 0) + w * f);
        const m = mix(A.m, B.m, f); m[column] = 0.5;
        made.set(key, verts.push({ p: mix(A.p, B.p, f), n: mix(A.n, B.n, f), uv: mix(A.uv, B.uv, f), m, ao: A.ao + (B.ao - A.ao) * f, inf,
          faces: A.faces.map((d, k) => mix(d, B.faces[k], f)), moods: A.moods.map((d, k) => mix(d, B.moods[k], f)) }) - 1);
      }
      return made.get(key);
    };
    list = list.flatMap((t) => {
      const s = t.map((i) => side(i) > 0);
      if (s[0] === s[1] && s[1] === s[2]) return [t];
      const lone = s[0] === s[1] ? 2 : s[1] === s[2] ? 0 : 1;
      const [a, b, c] = [t[lone], t[(lone + 1) % 3], t[(lone + 2) % 3]];
      if (side(a) === 0) return [t];
      const ab = split(a, b), ac = split(a, c);
      return [[a, ab, ac], [ab, b, c], [ab, c, ac]];
    });
  }

  // and draw each hem as a smooth line: its points move toward their neighbours along it
  {
    const on = (i) => [12, 13, 14].find((c) => verts[i].m[c] === 0.5);
    const along = verts.map(() => new Set());
    for (const t of list) for (let k = 0; k < 3; k++) {
      const a = t[k], b = t[(k + 1) % 3];
      if (on(a) !== undefined && on(a) === on(b)) { along[a].add(b); along[b].add(a); }
    }
    for (let pass = 0; pass < 4; pass++) {
      const was = verts.map((v) => v.p);
      verts.forEach((v, i) => { if (along[i].size === 2) { const [a, b] = [...along[i]]; v.p = was[i].map((x, k) => x * 0.5 + (was[a][k] + was[b][k]) * 0.25); } });
    }
  }

  const SKIN = 0, JERSEY = 1, SHORTS = 2, SOCK = 3, BOOT = 4;
  const OFFSET = [0, 0.07, 0.16, 0.04, 0.16]; // decimetres off the skin
  const regionOf = (t) => {
    const m = (k) => t.reduce((s, i) => s + verts[i].m[k], 0) / 3;
    return m(15) > 0.5 ? BOOT : m(14) > 0.5 ? SOCK : m(13) > 0.5 ? SHORTS : m(12) > 0.5 ? JERSEY : SKIN;
  };
  const region = list.map(regionOf);
  const lift = verts.map(() => 0);
  list.forEach((t, i) => t.forEach((v) => (lift[v] = Math.max(lift[v], OFFSET[region[i]]))));
  // a cut edge lies on the skin, so that cloth leaves it smoothly with no ridge or ruffle
  verts.forEach((v, i) => { if ([12, 13, 14].some((c) => v.m[c] === 0.5)) lift[i] = 0; });
  // and the vest comes away from the body only a few centimetres in from its edge
  verts.forEach((v, i) => { if (lift[i] === OFFSET[JERSEY]) lift[i] *= smooth(0, 0.7, v.m[12] - 0.5); });
  // corners shared by two regions are doubled, one for each
  const out = [], index = [], ids = new Map();
  list.forEach((t, i) => index.push(t.map((v) => {
    const key = v + ':' + region[i];
    if (!ids.has(key)) { ids.set(key, out.length); out.push({ ...verts[v], region: region[i], lift: lift[v] }); }
    return ids.get(key);
  })));

  const metres = out.map((v) => {
    const n = Math.hypot(...v.n) || 1;
    return [0, 1, 2].map((k) => (v.p[k] + (v.n[k] / n) * v.lift - (k === 1 ? floor : 0)) / 10);
  });
  // the field figure: the same points, fewer triangles, so a phone can run ten of them
  const positions = Float32Array.from(metres.flat());
  const far = [];
  for (let r = SKIN; r <= BOOT; r++) {
    const idx = Uint32Array.from(index.filter((_, i) => region[i] === r).flat());
    if (!idx.length) continue;
    const ratio = r === SKIN ? 0.34 : 0.22;
    const [small] = MeshoptSimplifier.simplify(idx, positions, 3, Math.max(36, Math.floor((idx.length * ratio) / 3) * 3), 0.02, ['LockBorder']);
    far.push(...small);
  }

  const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
  const i16 = (values) => b64(Int16Array.from(values, (x) => Math.round(x * 10000)));
  const byte = (x) => Math.round(clamp(x) * 255);
  const top4 = out.map((v) => {
    const l = [...v.inf].sort((a, b) => b[1] - a[1]).slice(0, 4), total = l.reduce((s, x) => s + x[1], 0) || 1;
    return [0, 1, 2, 3].map((k) => [l[k]?.[0] ?? 0, l[k] ? l[k][1] / total : 0]);
  });
  // only points of the head change with the face and the mood
  const moving = out.map((_, i) => i).filter((i) => [...out[i].faces, ...out[i].moods].some((d) => Math.hypot(...d) > 0.002));
  const round = (j) => [j[0] / 10, (j[1] - floor) / 10, j[2] / 10].map((x) => +x.toFixed(4));
  const eyeList = ['L', 'R'].map((s) => {
    const name = s === 'L' ? 'helper-l-eye' : 'helper-r-eye';
    const ids = [...new Set(groups[name].flat().map((c) => c[0]))];
    const lo = [0, 1, 2].map((k) => Math.min(...ids.map((i) => relaxed[i][k]))), hi = [0, 1, 2].map((k) => Math.max(...ids.map((i) => relaxed[i][k])));
    return { at: round([0, 1, 2].map((k) => (lo[k] + hi[k]) / 2)), radius: +((hi[0] - lo[0]) / 20).toFixed(4),
      // how far each face moves this eye
      faces: deltas.map((_, f) => {
        const sum = [0, 0, 0];
        for (const i of ids) { const d = new Map(); for (const [file, amount] of FACES[f]) if (exists(file)) for (const [v, x, y, z] of target(file)) if (v === i) d.set(file, [x * amount, y * amount, z * amount]); for (const [x, y, z] of d.values()) { sum[0] += x; sum[1] += y; sum[2] += z; } }
        return sum.map((x) => +(x / ids.length / 10).toFixed(4));
      }) };
  });
  const data = {
    height: +((Math.max(...groups.body.flat().map((c) => pos[c[0]][1])) - floor) / 10).toFixed(4),
    joints: joints.map(round), eyes: eyeList,
    p: i16(metres.flat()), n: b64(Int8Array.from(out.flatMap((v) => { const l = Math.hypot(...v.n) || 1; return v.n.map((x) => Math.round((x / l) * 127)); }))),
    uv: b64(Uint16Array.from(out.flatMap((v) => v.uv), (x) => Math.round(clamp(x) * 65535))),
    b: b64(Uint8Array.from(top4.flatMap((l) => l.map((x) => x[0])))), w: b64(Uint8Array.from(top4.flatMap((l) => l.map((x) => byte(x[1]))))),
    r: b64(Uint8Array.from(out, (v) => v.region)), o: b64(Uint8Array.from(out, (v) => byte(v.ao))),
    // scalp, jaw, moustache, goatee: where hair grows
    hair: b64(Uint8Array.from(out.flatMap((v) => [7, 8, 9, 10].map((k) => byte(v.region ? 0 : v.m[k]))))),
    i: b64(Uint16Array.from(index.flat())), far: b64(Uint16Array.from(far)),
    moving: b64(Uint16Array.from(moving)),
    faces: deltas.map((_, f) => i16(moving.flatMap((i) => out[i].faces[f].map((x) => x / 10)))),
    moods: expressions.map((_, e) => i16(moving.flatMap((i) => out[i].moods[e].map((x) => x / 10)))),
  };
  fs.mkdirSync(new URL('../src/web/three/athlete/', import.meta.url), { recursive: true });
  fs.writeFileSync(new URL('../src/web/three/athlete/figure.json', import.meta.url), JSON.stringify(data));
  console.log('athlete verts', out.length, 'tris', index.length, 'far', far.length / 3, 'moving', moving.length);
}
