// The figure everyone plays as: the close-up player's build, sleeveless kit and painted skin
// (scripts/athlete.mjs), on the game's own skeleton. Each face moves only the head. It is fetched
// after the game has started; until then the light figures stand in.
import * as THREE from 'three';

interface Data {
  height: number; joints: number[][]; eyes: { at: number[]; radius: number; faces: number[][] }[];
  p: string; n: string; uv: string; b: string; w: string; r: string; o: string; hair: string; i: string; far: string;
  moving: string; faces: string[]; moods: string[];
}
const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const shorts = (s: string) => new Int16Array(bytes(s).buffer);
const words = (s: string) => new Uint16Array(bytes(s).buffer);

/** The tone the skin map was painted in: a player's own tone is set against it. */
export const PAINTED = '#614035';

export interface Athlete {
  position: THREE.BufferAttribute; normal: THREE.BufferAttribute; skinIndex: THREE.BufferAttribute; skinWeight: THREE.BufferAttribute;
  index: THREE.BufferAttribute; far: THREE.BufferAttribute; skinUv: THREE.BufferAttribute; moods: THREE.BufferAttribute[];
  region: Uint8Array; ao: Float32Array; hair: Uint8Array; bone: Uint8Array;
  eyes: { at: number[]; radius: number }[];
  shape: { name: 'player'; height: number; joints: number[][] };
}

let data: Data | null = null;
export let skinMap: THREE.Texture | null = null;
const faces = new Map<number, Athlete>();
let shared: Pick<Athlete, 'skinIndex' | 'skinWeight' | 'index' | 'far' | 'skinUv' | 'moods' | 'region' | 'ao' | 'hair' | 'bone'> | null = null;

/** Hand over the figure: the game does once it has loaded, and tests do directly. */
export function useAthlete(figure: unknown, skin: THREE.Texture | null) {
  data = figure as Data | null; skinMap = skin; shared = null; faces.clear();
}

let fetching: Promise<boolean> | null = null;
export function loadAthlete(): Promise<boolean> {
  if (data) return Promise.resolve(true);
  return (fetching ??= (async () => {
    const [figure, url] = await Promise.all([import('./athlete/figure.json'), import('./athlete/skin.jpg?url')]);
    const skin = await new THREE.TextureLoader().loadAsync(url.default);
    skin.colorSpace = THREE.SRGBColorSpace; skin.anisotropy = 8;
    useAthlete(figure.default, skin);
    return true;
  })().catch(() => { fetching = null; return false; }));
}

function build(d: Data) {
  const moving = words(d.moving), count = shorts(d.p).length / 3;
  const region = bytes(d.r);
  const sparse = (s: string) => {
    const out = new Float32Array(count * 3), from = shorts(s);
    moving.forEach((v, i) => { for (let k = 0; k < 3; k++) out[v * 3 + k] = from[i * 3 + k]! / 10000; });
    return new THREE.BufferAttribute(out, 3);
  };
  return {
    skinIndex: new THREE.BufferAttribute(Uint16Array.from(bytes(d.b)), 4),
    skinWeight: new THREE.BufferAttribute(whole(bytes(d.w)), 4),
    index: new THREE.BufferAttribute(words(d.i), 1), far: new THREE.BufferAttribute(words(d.far), 1),
    skinUv: new THREE.BufferAttribute(Float32Array.from(words(d.uv), (x) => x / 65535), 2),
    moods: d.moods.map(sparse),
    region, ao: Float32Array.from(bytes(d.o), (x) => x / 255), hair: bytes(d.hair),
    bone: mainBone(bytes(d.b), bytes(d.w)),
  };
}
/** Each point's weights back to exactly one: stored as bytes they miss by a little, and on a figure
 * this tall that moves a point several millimetres, which frays every edge. */
function whole(weight: Uint8Array) {
  const out = new Float32Array(weight.length);
  for (let i = 0; i < weight.length; i += 4) {
    const all = weight[i]! + weight[i + 1]! + weight[i + 2]! + weight[i + 3]! || 1;
    for (let k = 0; k < 4; k++) out[i + k] = weight[i + k]! / all;
  }
  return out;
}

/** The bone each point follows most. */
function mainBone(bone: Uint8Array, weight: Uint8Array) {
  return Uint8Array.from({ length: bone.length / 4 }, (_, i) => {
    let best = 0;
    for (let k = 1; k < 4; k++) if (weight[i * 4 + k]! > weight[i * 4 + best]!) best = k;
    return bone[i * 4 + best]!;
  });
}

/** The figure with one of the game's faces, or null before it has arrived. */
export function athlete(face: number): Athlete | null {
  if (!data) return null;
  const d = data;
  shared ??= build(d);
  const id = d.faces[face] === undefined ? 0 : face;
  let out = faces.get(id);
  if (out) return out;
  const position = Float32Array.from(shorts(d.p), (x) => x / 10000);
  const normal = Float32Array.from(new Int8Array(bytes(d.n).buffer), (x) => x / 127);
  const moving = words(d.moving), delta = shorts(d.faces[id]!);
  moving.forEach((v, i) => { for (let k = 0; k < 3; k++) position[v * 3 + k]! += delta[i * 3 + k]! / 10000; });
  reshade(position, normal, shared.index.array, moving);
  out = {
    ...shared,
    position: new THREE.BufferAttribute(position, 3), normal: new THREE.BufferAttribute(normal, 3),
    eyes: d.eyes.map((e) => ({ at: e.at.map((x, k) => x + e.faces[id]![k]!), radius: e.radius })),
    shape: { name: 'player', height: d.height, joints: d.joints },
  };
  faces.set(id, out);
  return out;
}

/** New normals for the points a face has moved, copies of one point (at seams) counting as one. */
function reshade(position: Float32Array, normal: Float32Array, index: ArrayLike<number>, moving: Uint16Array) {
  const key = (v: number) => `${position[v * 3]!.toFixed(4)},${position[v * 3 + 1]!.toFixed(4)},${position[v * 3 + 2]!.toFixed(4)}`;
  const sum = new Map<string, number[]>(), mine = new Map<number, string>();
  for (const v of moving) { const k = key(v); mine.set(v, k); sum.set(k, [0, 0, 0]); }
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < index.length; i += 3) {
    const t = [index[i]!, index[i + 1]!, index[i + 2]!];
    if (!t.some((v) => mine.has(v))) continue;
    a.fromArray(position, t[0]! * 3); b.fromArray(position, t[1]! * 3).sub(a); c.fromArray(position, t[2]! * 3).sub(a);
    b.cross(c);
    for (const v of t) { const s = sum.get(mine.get(v) ?? ''); if (s) { s[0]! += b.x; s[1]! += b.y; s[2]! += b.z; } }
  }
  for (const [v, k] of mine) {
    const s = sum.get(k)!, l = Math.hypot(s[0]!, s[1]!, s[2]!);
    if (l) normal.set([s[0]! / l, s[1]! / l, s[2]! / l], v * 3);
  }
}

// ---- eyes: a ball of their own in each socket, so the iris stays round and sharp ----
const balls = new Map<number, THREE.BufferGeometry>();
const ballMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15 });
export function eyeball(radius: number) {
  let g = balls.get(radius);
  if (!g) {
    g = new THREE.SphereGeometry(radius, 20, 24).rotateX(Math.PI / 2);
    const p = g.getAttribute('position'), colour = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const angle = Math.acos(THREE.MathUtils.clamp(p.getZ(i) / radius, -1, 1));
      c.set(angle < 0.16 ? '#070504' : angle < 0.52 ? '#3a2012' : '#b9aaa2');
      colour.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colour, 3));
    balls.set(radius, g);
  }
  return new THREE.Mesh(g, ballMaterial);
}

// ---- hair: layers of the scalp itself, each dotted more finely than the one below ----
// length (m), layers, dots per metre, how much it rises rather than spreads
const CUTS: Record<string, [number, number, number, number]> = {
  'Low cut': [0.005, 5, 620, 0], 'Skin fade': [0.007, 6, 620, 0], Waves: [0.004, 4, 620, 0],
  Afro: [0.034, 16, 300, 0.2], 'Short twists': [0.014, 9, 200, 0.1], 'High top': [0.044, 18, 340, 1], Coils: [0.015, 10, 230, 0.1],
  Dreadlocks: [0.006, 4, 400, 0], Braids: [0.004, 3, 500, 0], 'Tied locs': [0.006, 4, 400, 0],
};
const grown = new WeakMap<Athlete, Map<string, THREE.BufferGeometry>>();
const coats = new Map<string, THREE.MeshStandardMaterial>();
function coat(colour: string, dots: number) {
  const key = colour + dots;
  let m = coats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.92, side: THREE.DoubleSide });
    m.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float layer; attribute float cover; varying float vLayer; varying float vCover; varying vec3 vRoot;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLayer = layer; vCover = cover; vRoot = position - normal * layer * 0.02;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLayer; varying float vCover; varying vec3 vRoot;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 cell = floor(vRoot * ${dots.toFixed(1)});
          float h = fract(sin(dot(cell, vec3(12.99, 78.23, 37.72))) * 43758.55);
          // thinner toward the hairline, and toward the tips
          if (h < vLayer * 0.78 || fract(h * 13.7) > vCover * 1.15) discard;
          diffuseColor.rgb *= 0.55 + 0.75 * vLayer;`);
    };
    m.customProgramCacheKey = () => `small-poles-hair ${dots}`;
    coats.set(key, m);
  }
  return m;
}

/** Hair standing out of the scalp, in the head bone's space; `head` is where that bone rests. */
export function scalpHair(a: Athlete, style: string, head: number[], colour: string) {
  const cut = CUTS[style];
  if (!cut) return null;
  const [length, layers, dots, rise] = cut;
  let own = grown.get(a);
  if (!own) grown.set(a, (own = new Map()));
  let g = own.get(style);
  if (!g) {
    const index = a.index.array, p = a.position.array, n = a.normal.array;
    const scalp = (v: number) => THREE.MathUtils.smoothstep(a.hair[v * 4]! / 255, 0.45, 0.95);
    const triangles: number[] = [];
    for (let i = 0; i < index.length; i += 3) if ([0, 1, 2].every((k) => a.hair[index[i + k]! * 4]! > 120)) triangles.push(index[i]!, index[i + 1]!, index[i + 2]!);
    const used = [...new Set(triangles)], place = new Map(used.map((v, i) => [v, i]));
    let top = -Infinity;
    for (const v of used) top = Math.max(top, p[v * 3 + 1]!);
    const position: number[] = [], normal: number[] = [], layer: number[] = [], cover: number[] = [], out: number[] = [];
    for (let l = 1; l <= layers; l++) {
      const first = position.length / 3, t = l / layers;
      for (const v of used) {
        const high = THREE.MathUtils.smoothstep(p[v * 3 + 1]!, top - 0.085, top - 0.015); // 1 on the crown
        let long = length * scalp(v);
        if (style === 'Skin fade') long *= 0.2 + 0.8 * high;
        if (style === 'High top') long *= 0.12 + 0.88 * high;
        if (style === 'Afro') long *= 0.55 + 0.45 * high;
        const up = rise * high;
        const d = [n[v * 3]! * (1 - up), n[v * 3 + 1]! * (1 - up) + up, n[v * 3 + 2]! * (1 - up)];
        for (let k = 0; k < 3; k++) position.push(p[v * 3 + k]! - head[k]! + d[k]! * long * t + n[v * 3 + k]! * 0.0008);
        normal.push(n[v * 3]!, n[v * 3 + 1]!, n[v * 3 + 2]!);
        layer.push(t); cover.push(scalp(v));
      }
      for (const v of triangles) out.push(first + place.get(v)!);
    }
    g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    g.setAttribute('layer', new THREE.Float32BufferAttribute(layer, 1));
    g.setAttribute('cover', new THREE.Float32BufferAttribute(cover, 1));
    g.setIndex(out);
    own.set(style, g);
  }
  const mesh = new THREE.Mesh(g, coat(colour, dots));
  mesh.receiveShadow = true;
  return mesh;
}
