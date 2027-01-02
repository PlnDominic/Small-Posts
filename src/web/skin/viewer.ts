// The skin and face test scene. Plain WebGL2 running the shaders in ./glsl; render.py runs the
// same ones offline for review pictures, so what one draws the other should too.
import * as THREE from 'three';
import scene from './scene.json';
import { hairStyle } from '../three/hair';
import type { Hair } from '../three/look';
import NOISE from './glsl/noise.glsl?raw';
import LIGHT from './glsl/light.glsl?raw';
import MESH from './glsl/mesh.vert?raw';
import SKIN from './glsl/skin.frag?raw';
import HAIR from './glsl/hair.frag?raw';
import DEPTH from './glsl/depth.frag?raw';
import BAKE from './glsl/bake.frag?raw';
import STRAND_V from './glsl/strand.vert?raw';
import STRAND from './glsl/strand.frag?raw';
import DILATE_V from './glsl/dilate.vert?raw';
import DILATE from './glsl/dilate.frag?raw';

type Span = [number, number];
interface Mesh { position: Span; normal: Span; ao: Span }
interface Lod { count: number; uv: Span; source: Span; masks: Span; body: Span; eyes: Span; lashes: Span }
interface Person {
  id: string; lo: Mesh & { masks?: Span }; hi: Mesh & { masks?: Span }; eyes: { c: number[] }[]; head: number[]; neck: number[]; lip: number[]; nose: number[];
  strands?: { position: Span; normal: Span; along: Span; index: Span };
}
interface Meta { scale: number; lods: { lo: Lod; hi: Lod }; people: Person[] }
type Light = (typeof scene.lights)['sun'];
type Quality = keyof typeof scene.quality;
// the last five are only set for the close-up test player
type Look = Omit<(typeof scene.people)[number], 'test' | 'thin' | 'gloss' | 'style' | 'number' | 'kit'> & { test?: boolean; thin?: number; gloss?: number; style?: number; number?: number; kit?: string[]; trim?: string[] };

/** One of the squad, to be drawn in the close-up player's detail with their own face and colours. */
export interface Who {
  face: number; skin: string; hair: Hair; beard: number; number: number;
  shirt: string; second: string; shorts: string; socks: string; boots: string;
}

// how each haircut is drawn here: length of the grown hair, how coiled, waves; ropes and shapes are added on top
const CUT: Record<Hair, { long: number; fade?: number; curl: [number, number, number] }> = {
  'Low cut': { long: 0.0022, curl: [0.5, 0, 1500] }, 'Skin fade': { long: 0.0022, fade: 1, curl: [0.5, 0, 1500] }, Waves: { long: 0.0018, curl: [0.4, 1, 1600] },
  Afro: { long: 0.032, curl: [1, 0, 620] }, 'Short twists': { long: 0.011, curl: [1, 0, 620] }, Dreadlocks: { long: 0.002, curl: [0.5, 0, 1500] },
  Braids: { long: 0.0015, curl: [0.5, 0, 1500] }, 'High top': { long: 0.003, fade: 0.8, curl: [0.8, 0, 900] }, 'Tied locs': { long: 0.002, curl: [0.5, 0, 1500] }, Coils: { long: 0.013, curl: [1, 0, 760] },
};
const ROPES: Hair[] = ['Dreadlocks', 'Braids', 'High top', 'Tied locs'];

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Where the picture goes when the game shows one player close up, without the test page's panel. */
export interface Stage { canvas: HTMLCanvasElement; say: (text: string) => void }
export interface CloseUp { shot: (shot: 'face' | 'body') => void; close: () => void }

/** New normals for the points a face has moved, copies of one point (at seams) counting as one. */
function renormal(at: Float32Array, normal: Float32Array, index: Uint32Array, moving: Uint32Array) {
  const sum = new Map<string, number[]>(), mine = new Map<number, string>();
  for (const v of moving) { const k = `${at[v * 3]!.toFixed(4)},${at[v * 3 + 1]!.toFixed(4)},${at[v * 3 + 2]!.toFixed(4)}`; mine.set(v, k); sum.set(k, [0, 0, 0]); }
  for (let i = 0; i < index.length; i += 3) {
    const t = [index[i]!, index[i + 1]!, index[i + 2]!];
    if (!mine.has(t[0]!) && !mine.has(t[1]!) && !mine.has(t[2]!)) continue;
    const p = t.map((v) => [at[v * 3]!, at[v * 3 + 1]!, at[v * 3 + 2]!] as V);
    const n = cross(sub(p[1]!, p[0]!), sub(p[2]!, p[0]!));
    for (const v of t) { const s = sum.get(mine.get(v) ?? ''); if (s) { s[0]! += n[0]; s[1]! += n[1]; s[2]! += n[2]; } }
  }
  for (const [v, k] of mine) { const s = sum.get(k)!; if (Math.hypot(...s)) normal.set(norm(s), v * 3); }
}

// ---- small matrix helpers, column major as GL wants them ----
type V = [number, number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = (a: number[]): V => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function lookAt(eye: V, at: V): number[] {
  const f = norm(sub(at, eye)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f);
  return [r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, eye), -dot(u, eye), dot(f, eye), 1];
}
const perspective = (fov: number, aspect: number, near = 0.05, far = 60) => {
  const t = 1 / Math.tan((fov * Math.PI) / 360);
  return [t / aspect, 0, 0, 0, 0, t, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0];
};
const ortho = (r: number, near: number, far: number) => [1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -2 / (far - near), 0, 0, 0, -(far + near) / (far - near), 1];
const mul = (a: number[], b: number[]) => b.map((_, i) => { const c = Math.floor(i / 4) * 4, r = i % 4; return a[r] * b[c] + a[r + 4] * b[c + 1] + a[r + 8] * b[c + 2] + a[r + 12] * b[c + 3]; });
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

export async function start(stage?: Stage, who?: Who): Promise<CloseUp | undefined> {
  const canvas = stage?.canvas ?? $<HTMLCanvasElement>('view');
  const say = stage?.say ?? ((text: string) => { $('state').textContent = text; });
  const gl = canvas.getContext('webgl2', { antialias: true, preserveDrawingBuffer: false });
  if (!gl) { say('This phone or browser cannot show 3D here (no WebGL 2).'); return; }
  const [meta, packed] = await Promise.all([
    fetch('/skin/people.json').then((r) => r.json() as Promise<Meta>),
    fetch('/skin/people.bin.gz').then((r) => { if (!r.ok || !r.body) throw new Error('players did not load'); return r; }),
  ]);
  // some servers unpack .gz on the way, so look at the first bytes before unpacking
  let blob = await packed.arrayBuffer();
  const head = new Uint8Array(blob, 0, 2);
  if (head[0] === 0x1f && head[1] === 0x8b) blob = await new Response(new Blob([blob]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const u8 = (s: Span) => new Uint8Array(blob, s[0], s[1]);
  const i8 = (s: Span) => new Int8Array(blob, s[0], s[1]);
  const i16 = (s: Span) => new Int16Array(blob, s[0], s[1]);
  const f32 = (s: Span) => new Float32Array(blob, s[0], s[1]);
  const u32 = (s: Span) => new Uint32Array(blob, s[0], s[1]);

  // ---- one of the squad: the close-up player's figure with this face, skin, hair and kit ----
  let squad: { person: Person; look: Look; move: (at: Float32Array, normal: Float32Array) => void } | null = null;
  if (who) {
    const [info, moves] = await Promise.all([
      fetch('/skin/faces.json').then((r) => r.json() as Promise<{ moving: number; eyes: number[][][] }>),
      fetch('/skin/faces.bin.gz').then(async (r) => {
        if (!r.ok) throw new Error('faces did not load');
        let b = await r.arrayBuffer();
        const first = new Uint8Array(b, 0, 2);
        if (first[0] === 0x1f && first[1] === 0x8b) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
        return b;
      }),
    ]);
    const nii = meta.people.find((p) => scene.people.some((s) => s.id === p.id && 'test' in s))!;
    const face = info.eyes[who.face] ? who.face : 0, n = info.moving;
    const moving = new Uint32Array(moves, 0, n), delta = new Int16Array(moves, n * 4 + face * n * 6, n * 3);
    const base = scene.people.find((s) => s.id === nii.id) as Look;
    const cut = CUT[who.hair], own = [2, 3, 4, 5, 8, 9, 11, 12, 14, 15].includes(who.face);
    // moustache, goatee and beard, for the beard chosen (see BEARDS) or else the face's own
    const beard = [own ? [0.0012, 0.0016, 0] : [0, 0, 0], [0, 0, 0], [0.0009, 0.0009, 0.0009], [0.0018, 0.0045, 0], [0.0022, 0.005, 0.006]][who.beard] ?? [0, 0, 0];
    const mix = (a: string, b: string, t: number) => '#' + hex(a).map((x, i) => Math.round((x + (hex(b)[i]! - x) * t) * 255).toString(16).padStart(2, '0')).join('');
    const look: Look = {
      ...base, id: 'squad', tone: who.skin, lip: mix(who.skin, '#70433e', 0.5), cut: [cut.long, beard[0]!, beard[1]!, beard[2]!],
      fade: cut.fade ?? 0.35, curl: cut.curl, thin: 0.05, number: who.number, kit: [who.shirt, who.shorts, who.socks, who.boots], trim: [who.second, who.second],
    };
    const person: Person = { ...nii, id: 'squad', eyes: nii.eyes.map((e, i) => ({ ...e, c: e.c.map((x, k) => x + info.eyes[face]![i]![k]!) })), strands: undefined };
    squad = {
      person, look,
      move(at, normal) {
        moving.forEach((v, i) => { for (let k = 0; k < 3; k++) at[v * 3 + k] += delta[i * 3 + k]! * meta.scale; });
        renormal(at, normal, u32(meta.lods.hi.body), moving);
      },
    };
  }

  // ---- programs ----
  interface Program { p: WebGLProgram; set: (name: string, value: number | number[]) => void; attrs: Map<string, number> }
  function program(vs: string, fs: string, lit = false): Program {
    const head = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\n' + NOISE + '\n';
    const p = gl!.createProgram()!;
    for (const [type, src] of [[gl!.VERTEX_SHADER, head + vs], [gl!.FRAGMENT_SHADER, head + (lit ? LIGHT : '') + fs]] as const) {
      const s = gl!.createShader(type)!;
      gl!.shaderSource(s, src); gl!.compileShader(s);
      if (!gl!.getShaderParameter(s, gl!.COMPILE_STATUS)) throw new Error('shader: ' + gl!.getShaderInfoLog(s));
      gl!.attachShader(p, s);
    }
    gl!.linkProgram(p);
    if (!gl!.getProgramParameter(p, gl!.LINK_STATUS)) throw new Error('link: ' + gl!.getProgramInfoLog(p));
    const uniforms = new Map<string, { at: WebGLUniformLocation; type: number }>();
    for (let i = 0; i < gl!.getProgramParameter(p, gl!.ACTIVE_UNIFORMS); i++) {
      const u = gl!.getActiveUniform(p, i)!;
      uniforms.set(u.name, { at: gl!.getUniformLocation(p, u.name)!, type: u.type });
    }
    const attrs = new Map<string, number>();
    for (let i = 0; i < gl!.getProgramParameter(p, gl!.ACTIVE_ATTRIBUTES); i++) {
      const a = gl!.getActiveAttrib(p, i)!;
      attrs.set(a.name, gl!.getAttribLocation(p, a.name));
    }
    return {
      p, attrs,
      set(name, value) {
        const u = uniforms.get(name);
        if (!u) return;
        const v = typeof value === 'number' ? [value] : value;
        if (u.type === gl!.FLOAT) gl!.uniform1f(u.at, v[0]);
        else if (u.type === gl!.FLOAT_VEC2) gl!.uniform2fv(u.at, v);
        else if (u.type === gl!.FLOAT_VEC3) gl!.uniform3fv(u.at, v);
        else if (u.type === gl!.FLOAT_VEC4) gl!.uniform4fv(u.at, v);
        else if (u.type === gl!.FLOAT_MAT4) gl!.uniformMatrix4fv(u.at, false, v);
        else gl!.uniform1i(u.at, v[0]);
      },
    };
  }
  const P = {
    skin: program(MESH, SKIN, true), hair: program(MESH, HAIR, true), depth: program(MESH, DEPTH), bake: program(MESH, BAKE),
    strand: program(STRAND_V, STRAND, true), strandDepth: program(STRAND_V, DEPTH), dilate: program(DILATE_V, DILATE),
  };

  // ---- meshes ----
  type Attr = [name: string, buffer: WebGLBuffer, size: number];
  interface Draw { ibo: WebGLBuffer; count: number }
  const buffer = (data: ArrayBufferView, target: number = gl.ARRAY_BUFFER) => { const b = gl.createBuffer()!; gl.bindBuffer(target, b); gl.bufferData(target, data as ArrayBufferView<ArrayBuffer>, gl.STATIC_DRAW); return b; };
  const indexed = (data: Uint32Array): Draw => { gl.bindVertexArray(null); return { ibo: buffer(data, gl.ELEMENT_ARRAY_BUFFER), count: data.length }; };
  const float = (n: number, f: (i: number) => number) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = f(i); return a; };

  const maskBuffers = (m: ArrayLike<number>, n: number) => [0, 1, 2, 3].map((k) => buffer(float(n * 4, (i) => m[Math.floor(i / 4) * 16 + k * 4 + (i % 4)] / 255)));
  const topology = (lod: 'lo' | 'hi') => {
    const L = meta.lods[lod], n = L.count, m = u8(L.masks), body = u32(L.body);
    const masks = maskBuffers(m, n);
    // only triangles that can grow hair go through the shells: brows, scalp, beard
    const hairy = (v: number) => m[v * 16 + 6] > 20 || m[v * 16 + 7] > 20 || m[v * 16 + 8] > 20 || m[v * 16 + 9] > 20 || m[v * 16 + 10] > 20;
    const some: number[] = [];
    for (let i = 0; i < body.length; i += 3) if (hairy(body[i]) || hairy(body[i + 1]) || hairy(body[i + 2])) some.push(body[i], body[i + 1], body[i + 2]);
    return { n, uv: buffer(f32(L.uv)), masks, body: indexed(body), eyes: indexed(u32(L.eyes)), lashes: indexed(u32(L.lashes)), hair: indexed(new Uint32Array(some)) };
  };
  const tops = new Map<string, ReturnType<typeof topology>>();
  const top = (lod: 'lo' | 'hi') => tops.get(lod) ?? tops.set(lod, topology(lod)).get(lod)!;

  const meshes = new Map<string, Attr[]>();
  function mesh(person: Person, lod: 'lo' | 'hi'): Attr[] {
    const key = person.id + lod;
    let a = meshes.get(key);
    if (!a) {
      const t = top(lod), m = person[lod], p = i16(m.position), nn = i8(m.normal), ao = u8(m.ao);
      const at = float(t.n * 3, (i) => p[i] * meta.scale), normal = float(t.n * 3, (i) => nn[Math.floor(i / 3) * 4 + (i % 3)] / 127);
      if (squad && person === squad.person) squad.move(at, normal);
      a = [
        ['position', buffer(at), 3],
        ['normal', buffer(normal), 3],
        ['uv', t.uv, 2], ['ao', buffer(float(t.n, (i) => ao[i] / 255)), 1],
        // a sleeveless player carries his own kit weights
        ...(m.masks ? maskBuffers(u8(m.masks), t.n) : t.masks).map((b, i): Attr => ['m' + i, b, 4]),
      ];
      meshes.set(key, a);
    }
    return a;
  }
  const strands = new Map<string, { attrs: Attr[]; draw: Draw }>();
  // the same ropes and shapes the match figure wears, set on this head
  if (squad && who && ROPES.includes(who.hair)) {
    const m = squad.person.hi, p = i16(m.position), masks = u8(m.masks ?? meta.lods.hi.masks), head = squad.person.head;
    const scalp: THREE.Vector3[] = [];
    for (let v = 0; v < meta.lods.hi.count; v++) {
      const y = p[v * 3 + 1]! * meta.scale;
      if (masks[v * 16 + 7]! > 230 && y > head[1]! + 0.06) scalp.push(new THREE.Vector3(p[v * 3]! * meta.scale - head[0]!, y - head[1]!, p[v * 3 + 2]! * meta.scale - head[2]!));
    }
    const shape = hairStyle(who.hair, scalp);
    if (shape) {
      const g = shape.index ? shape.toNonIndexed() : shape;
      const position = Float32Array.from(g.getAttribute('position').array);
      for (let i = 0; i < position.length; i++) position[i] += head[i % 3]!;
      strands.set('squad', {
        attrs: [['position', buffer(position), 3], ['normal', buffer(Float32Array.from(g.getAttribute('normal').array)), 3], ['along', buffer(new Float32Array(position.length / 3).fill(0.35)), 1]],
        draw: indexed(Uint32Array.from({ length: position.length / 3 }, (_, i) => i)),
      });
      squad.person.strands = {} as Person['strands'];
    }
  }
  function locks(person: Person) {
    if (!person.strands) return null;
    let s = strands.get(person.id);
    if (!s) {
      const x = person.strands;
      s = { attrs: [['position', buffer(f32(x.position)), 3], ['normal', buffer(f32(x.normal)), 3], ['along', buffer(f32(x.along)), 1]], draw: indexed(u32(x.index)) };
      strands.set(person.id, s);
    }
    return s;
  }
  const vaos = new Map<Attr[], Map<Program, WebGLVertexArrayObject>>();
  function draw(prog: Program, attrs: Attr[], d: Draw) {
    let per = vaos.get(attrs);
    if (!per) vaos.set(attrs, (per = new Map()));
    let vao = per.get(prog);
    if (!vao) {
      vao = gl!.createVertexArray()!;
      gl!.bindVertexArray(vao);
      for (const [name, b, size] of attrs) {
        const at = prog.attrs.get(name);
        if (at === undefined) continue;
        gl!.bindBuffer(gl!.ARRAY_BUFFER, b); gl!.enableVertexAttribArray(at); gl!.vertexAttribPointer(at, size, gl!.FLOAT, false, 0, 0);
      }
      per.set(prog, vao);
    }
    gl!.bindVertexArray(vao);
    gl!.bindBuffer(gl!.ELEMENT_ARRAY_BUFFER, d.ibo);
    gl!.drawElements(gl!.TRIANGLES, d.count, gl!.UNSIGNED_INT, 0);
  }

  // ---- texture maps, painted on the graphics chip the first time a player is shown ----
  const texture = (size: number, mip: boolean) => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const target = (t: WebGLTexture) => { const f = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return f; };
  const quad: Attr[] = [['position', buffer(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0])), 3]];
  const triangle = indexed(new Uint32Array([0, 1, 2]));
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const look = (id: string): Look => (squad && id === 'squad' ? squad.look : scene.people.find((p) => p.id === id)!);
  const maps = new Map<string, WebGLTexture[]>();
  function bake(person: Person, lod: 'lo' | 'hi', size: number) {
    const key = person.id + size;
    const had = maps.get(key);
    if (had) return had;
    // keep graphics memory low: a new size throws the old pictures away
    for (const [k, t] of maps) if (!k.endsWith(String(size))) { t.forEach((x) => gl!.deleteTexture(x)); maps.delete(k); }
    const lk = look(person.id), g = gl!;
    g.disable(g.DEPTH_TEST); g.viewport(0, 0, size, size);
    for (const unit of [0, 1, 2]) { g.activeTexture(g.TEXTURE0 + unit); g.bindTexture(g.TEXTURE_2D, null); }
    g.activeTexture(g.TEXTURE0);
    const raw = [0, 1].map((which) => {
      const t = texture(size, false), f = target(t);
      g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT);
      const p = P.bake;
      g.useProgram(p.p);
      for (const [n, v] of Object.entries({ uBake: 1, uPart: 0, uShell: 0, uPlace: [0, 0, 0, 0], uViewProj: identity, uLightViewProj: identity, uMap: which, uTone: hex(lk.tone), uLipTone: hex(lk.lip), uThin: lk.thin ?? 0, uMarks: lk.marks, uSeed: lk.seed, uEyeL: person.eyes[0].c, uLip: person.lip, uNose: person.nose, uCut: lk.cut, uPainted: 0 })) p.set(n, v);
      draw(p, mesh(person, lod), top(lod).body);
      draw(p, mesh(person, lod), top(lod).eyes);
      g.deleteFramebuffer(f);
      return t;
    });
    const done = raw.map((t) => {
      const out = texture(size, true), f = target(out);
      const p = P.dilate;
      g.useProgram(p.p);
      g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, t);
      g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, raw[1]);
      p.set('uImage', 0); p.set('uCover', 1); p.set('uTexel', 1 / size);
      draw(p, quad, triangle);
      g.deleteFramebuffer(f);
      g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, out); g.generateMipmap(g.TEXTURE_2D);
      return out;
    });
    raw.forEach((t) => g.deleteTexture(t));
    maps.set(key, done);
    return done;
  }

  // ---- shadow map ----
  let shadowSize = 0, shadowTex: WebGLTexture | null = null, shadowFbo: WebGLFramebuffer | null = null;
  function shadowTarget(size: number) {
    if (size === shadowSize) return;
    if (shadowTex) { gl!.deleteTexture(shadowTex); gl!.deleteFramebuffer(shadowFbo); }
    shadowSize = size;
    shadowTex = gl!.createTexture()!;
    gl!.activeTexture(gl!.TEXTURE2);
    gl!.bindTexture(gl!.TEXTURE_2D, shadowTex);
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.DEPTH_COMPONENT24, size, size, 0, gl!.DEPTH_COMPONENT, gl!.UNSIGNED_INT, null);
    for (const [k, v] of [[gl!.TEXTURE_MIN_FILTER, gl!.NEAREST], [gl!.TEXTURE_MAG_FILTER, gl!.NEAREST], [gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE], [gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE]]) gl!.texParameteri(gl!.TEXTURE_2D, k, v);
    shadowFbo = gl!.createFramebuffer()!;
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, shadowFbo);
    gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.DEPTH_ATTACHMENT, gl!.TEXTURE_2D, shadowTex, 0);
    gl!.drawBuffers([gl!.NONE]); gl!.readBuffer(gl!.NONE);
  }

  // ---- what is on screen ----
  const star = Math.max(0, scene.people.findIndex((p) => 'test' in p));
  const state = { who: star, shot: 'face', light: 'arena', quality: (Math.min(screen.width, screen.height) < 500 ? 'medium' : 'high') as Quality, compare: 'none', sweat: 0.72, yaw: 0, time: 0 };

  interface Pane { x: number; w: number; quality: Quality; sweat: number; tag: string }
  function panes(): Pane[] {
    const w = canvas.width, h = Math.floor(w / 2);
    if (state.compare === 'sweat') return [{ x: 0, w: h, quality: state.quality, sweat: 0, tag: 'Dry' }, { x: h, w: w - h, quality: state.quality, sweat: Math.max(state.sweat, 0.85), tag: 'Sweaty' }];
    if (state.compare === 'quality') return [{ x: 0, w: h, quality: 'high', sweat: state.sweat, tag: 'High' }, { x: h, w: w - h, quality: 'low', sweat: state.sweat, tag: 'Low' }];
    return [{ x: 0, w, quality: state.quality, sweat: state.sweat, tag: '' }];
  }

  function render(pane: Pane) {
    const g = gl!, Q = scene.quality[pane.quality], lod = Q.lod as 'lo' | 'hi';
    const lt = (scene.lights as Record<string, Light>)[state.light];
    const all = state.who < 0;
    const shown = squad ? [squad.person] : all ? meta.people.filter((p) => !look(p.id).test) : [meta.people[state.who]];
    const actors = shown.map((person, i) => ({ person, place: [all ? (i - 2) * 0.66 : 0, 0, 0, state.yaw], maps: bake(person, lod, state.shot === 'body' ? Math.min(Q.map, 1024) : Q.map) }));
    const height = canvas.height, aspect = pane.w / height;
    const face = state.shot === 'face' && !all;
    const person = shown[0];
    const at: V = face ? [0, person.eyes[0].c[1] - 0.025, 0.04] : [0, 0.95, 0];
    // stand back far enough for the whole head, body or line-up to fit the pane
    const wide = face ? 0.3 : all ? 3.4 : 1.1, tall = face ? 0.4 : 2.05, fov = face ? 18 : 24;
    const far = Math.max(tall, wide / aspect) / 2 / Math.tan((fov * Math.PI) / 360);
    const eye: V = [0, face ? person.eyes[0].c[1] : 1.1, at[2] + far];
    const view = mul(perspective(fov, aspect), lookAt(eye, at));
    const sun = norm(lt.sun), radius = face ? 0.3 : all ? 2.0 : 1.2;
    const centre: V = face ? at : [0, 0.93, 0];
    const lightVp = mul(ortho(radius, 0.1, 12), lookAt([centre[0] + sun[0] * 5, centre[1] + sun[1] * 5, centre[2] + sun[2] * 5], centre));

    if (Q.shadow) {
      shadowTarget(Math.min(Q.shadow, g.getParameter(g.MAX_TEXTURE_SIZE)));
      g.activeTexture(g.TEXTURE2); g.bindTexture(g.TEXTURE_2D, null);
      g.bindFramebuffer(g.FRAMEBUFFER, shadowFbo);
      g.viewport(0, 0, shadowSize, shadowSize); g.disable(g.SCISSOR_TEST); g.enable(g.DEPTH_TEST); g.clearDepth(1); g.clear(g.DEPTH_BUFFER_BIT);
      for (const a of actors) {
        g.useProgram(P.depth.p);
        for (const [n, v] of Object.entries({ uViewProj: lightVp, uLightViewProj: lightVp, uPlace: a.place, uPart: 0, uBake: 0, uShell: 0, uEyeL: a.person.eyes[0].c })) P.depth.set(n, v);
        draw(P.depth, mesh(a.person, lod), top(lod).body);
        const l = locks(a.person);
        if (l) { g.useProgram(P.strandDepth.p); P.strandDepth.set('uViewProj', lightVp); P.strandDepth.set('uLightViewProj', lightVp); P.strandDepth.set('uPlace', a.place); draw(P.strandDepth, l.attrs, l.draw); }
      }
    }

    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.viewport(pane.x, 0, pane.w, height); g.enable(g.SCISSOR_TEST); g.scissor(pane.x, 0, pane.w, height);
    g.enable(g.DEPTH_TEST); g.clearColor(lt.back[0], lt.back[1], lt.back[2], 1); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    const common = {
      uViewProj: view, uLightViewProj: lightVp, uCam: eye, uSunDir: sun, uSunColor: lt.sunColor, uSky: lt.sky, uGround: lt.ground,
      uFill1Dir: norm(lt.fill1[0] as number[]), uFill1Color: lt.fill1[1] as number[], uFill2Dir: norm(lt.fill2[0] as number[]), uFill2Color: lt.fill2[1] as number[],
      uExposure: lt.exposure, uShadowMap: 2, uShadowTexel: 1 / Math.max(1, shadowSize), uShadows: Q.shadow ? 1 : 0, uHigh: Q.high, uBake: 0,
    };
    const s = scene.sss;
    const shells = state.shot === 'body' ? Math.min(Q.shells, 8) : Q.shells;
    for (const a of actors) {
      const lk = look(a.person.id), t = top(lod), m = mesh(a.person, lod);
      const kit = lk.kit ?? scene.kit;
      if (shadowTex) { g.activeTexture(g.TEXTURE2); g.bindTexture(g.TEXTURE_2D, shadowTex); }
      g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, a.maps[0]);
      g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, a.maps[1]);
      const each = { ...common, uPlace: a.place, uEyeL: a.person.eyes[0].c, uEyeR: a.person.eyes[1].c };
      const use = (p: Program, more: Record<string, number | number[]>) => { g.useProgram(p.p); for (const [n, v] of Object.entries({ ...each, ...more })) p.set(n, v); };
      use(P.skin, { uShell: 0, uAlbedo: 0, uData: 1, uSss: [s.radius, s.intensity, s.transmission, s.specular], uSssColor: s.colour, uThickness: s.thickness, uSweat: pane.sweat, uTime: state.time, uKit1: hex(kit[0]), uKit2: hex(kit[1]), uKit3: hex(kit[2]), uKit4: hex(kit[3]), uTri1: hex(lk.trim?.[0] ?? kit[2]!), uTri2: hex(lk.trim?.[1] ?? kit[3]!), uIris: hex(lk.iris),
        uStyle: lk.style ?? 0, uNumber: lk.number ?? 0, uNumberY: a.person.neck[1] - 0.19, uGloss: lk.gloss ?? 0 });
      for (const [part, d] of [[0, t.body], [1, t.eyes], [2, t.lashes]] as const) { P.skin.set('uPart', part); draw(P.skin, m, d); }
      use(P.hair, { uNoBrow: lk.style ?? 0, uPart: 3, uHair: lk.cut, uFade: lk.fade, uCurl: lk.curl, uHairColor: hex(lk.hair) });
      gl!.enable(gl!.BLEND); gl!.blendFuncSeparate(gl!.SRC_ALPHA, gl!.ONE_MINUS_SRC_ALPHA, gl!.ONE, gl!.ONE_MINUS_SRC_ALPHA);
      for (let i = 1; i <= shells; i++) { P.hair.set('uShell', i / shells); draw(P.hair, m, t.hair); }
      gl!.disable(gl!.BLEND);
      const l = locks(a.person);
      if (l) { use(P.strand, { uHairColor: hex(lk.hair) }); draw(P.strand, l.attrs, l.draw); }
    }
  }

  let queued = false;
  let closed = false;
  function frame() {
    queued = false;
    if (closed) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const began = performance.now();
    const list = panes();
    for (const p of list) render(p);
    gl!.finish();
    if (!stage) {
      $('speed').textContent = `This picture took ${Math.round(performance.now() - began)} ms.`;
      $('tags').replaceChildren(...list.map((p) => Object.assign(document.createElement('span'), { textContent: p.tag })));
    }
    say(gl!.isContextLost() ? 'The phone ran out of graphics memory. Reload, or pick Medium quality.' : '');
  }
  const redraw = () => { if (!queued) { queued = true; requestAnimationFrame(frame); } };

  // ---- turning the player, wherever the picture is ----
  let dragging: number | null = null;
  canvas.addEventListener('pointerdown', (e) => { dragging = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (dragging === null) return; state.yaw += (e.clientX - dragging) * 0.01; dragging = e.clientX; redraw(); });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { dragging = null; });
  addEventListener('resize', redraw);
  canvas.addEventListener('webglcontextlost', () => { if (!closed) say('The phone ran out of graphics memory. Close this and try again.'); });
  const handle: CloseUp = {
    shot: (shot) => { state.shot = shot; state.yaw = 0; redraw(); },
    // hand the graphics memory back at once: the game needs it for the match
    close: () => { closed = true; removeEventListener('resize', redraw); gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
  if (stage) { redraw(); return handle; }

  // ---- controls ----
  const picker = $('who');
  const names = [...scene.people.map((p, i) => [p.name, i] as const), ['All five', -1] as const];
  const note = () => { $('note').textContent = state.who < 0 ? 'Five original players side by side.' : `${scene.people[state.who].name}: ${scene.people[state.who].note}.`; };
  for (const [name, i] of names) {
    const b = Object.assign(document.createElement('button'), { textContent: name, type: 'button' });
    b.addEventListener('click', () => {
      state.who = i; state.yaw = 0;
      if (i < 0) { state.shot = 'body'; $<HTMLSelectElement>('shot').value = 'body'; }
      [...picker.children].forEach((c) => c.setAttribute('aria-pressed', String(c === b)));
      note(); say('Painting…'); setTimeout(redraw, 20);
    });
    b.setAttribute('aria-pressed', String(i === state.who));
    picker.append(b);
  }
  $('light').append(...Object.entries(scene.lights).map(([id, l]) => new Option(l.name, id)));
  $<HTMLSelectElement>('quality').value = state.quality;
  $<HTMLSelectElement>('light').value = state.light;
  $<HTMLInputElement>('sweat').value = String(state.sweat);
  $('sweat-name').textContent = 'Drops';
  for (const id of ['shot', 'light', 'quality', 'compare'] as const)
    $<HTMLSelectElement>(id).addEventListener('change', (e) => {
      (state as unknown as Record<string, string>)[id] = (e.target as HTMLSelectElement).value;
      if (id === 'shot' && state.shot === 'face' && state.who < 0) (picker.children[0] as HTMLButtonElement).click();
      say('Painting…'); setTimeout(redraw, 20);
    });
  const sweatName = (s: number) => (s < 0.08 ? 'Dry' : s < 0.45 ? 'Sheen' : s < 0.8 ? 'Drops' : 'Exhausted');
  $<HTMLInputElement>('sweat').addEventListener('input', (e) => { state.sweat = Number((e.target as HTMLInputElement).value); $('sweat-name').textContent = sweatName(state.sweat); redraw(); });
  note(); redraw();
  return handle;
}
