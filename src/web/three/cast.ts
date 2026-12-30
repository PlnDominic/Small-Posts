// The squad built in Blender (scripts/blender/player.py and pack.py): one body and one set of
// textures, and for each of the ten his own face and crop. They are fetched after the game has
// started and then stand in for the lighter figures, on the same skeleton, so every pose still works.
import * as THREE from 'three';
import { dust } from './dirt';
import { hairStyle } from './hair';
import { badge, lettering } from './badges';
import { bib } from './bib';
import { SHAPES, BONE_NAMES } from './people-data';
import { PATTERNS, type Pattern } from '../kits';
import type { Person } from './people';
import type { Mood } from './faces';
import type { Hair } from './look';

interface Part { kind: string; verts: number; tris: number; position: number; normal: number; skinIndex: number; skinWeight: number; index: number; uv?: number; color?: number; fade?: number; morphs?: number[]; sleeves?: { at: number[]; along: number[] }[]; print?: { side: number; chest: number; back: number } }
type Own = Record<string, Partial<Part> & { kind: string; verts: number; position: number; normal: number }>;
type Level = 'near' | 'far';
interface Body { meta: Part; geometry: THREE.BufferGeometry }
export interface Cast { levels: Map<string, Record<Level, Body[]>>; skin: THREE.Texture; normal: THREE.Texture; rough: THREE.Texture }
export interface Dressing {
  shirt: string; trim: string; shorts: string; socks: string; boots: string; pattern: Pattern;
  skin: string; style: Hair; hair: string; name: string; number: number; team: string; bib?: string;
}

export const WHO = [['kudom', 'kwesismith', 'lidin', 'farbeng', 'mawuli', 'speezy'], ['ben', 'cyrus', 'suncity', 'richie', 'anokye', 'damptey']];
const DELTA = 0.1 / 32767;            // as pack.py wrote them
const PAINTED = new THREE.Color('#70472f'); // the tone the skin texture was painted in
/** Hair that has greyed; everyone else's is as the squad list says. */
const GREY: Record<string, string> = { anokye: '#6a645f' };
/** Parts that are hair or eyes: no dust on them, and no shadow from them. */
const CLEAN = new Set(['hair', 'lash', 'stubble', 'beard', 'eyes']);
/** Styles that stand off the head, worn over the Blender crop; the others are the crop alone. */
const TALL: Hair[] = ['Afro', 'Short twists', 'Dreadlocks', 'Braids'];

async function bytes(path: string) {
  const r = await fetch(path);
  if (!r.ok) throw new Error(`no ${path}`);
  let blob = await r.blob();
  const start = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (start[0] === 0x1f && start[1] === 0x8b) blob = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).blob();
  return blob.arrayBuffer();
}
const json = async <T>(path: string) => JSON.parse(new TextDecoder().decode(await bytes(path))) as T;
async function picture(name: string, colour: boolean) {
  const r = await fetch(`/players/${name}.jpg`);
  if (!r.ok) throw new Error(`no ${name}`);
  const t = new THREE.Texture(await createImageBitmap(await r.blob(), { imageOrientation: 'flipY' }));
  t.flipY = false; t.anisotropy = 4; t.needsUpdate = true;
  if (colour) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function geometry(p: Part, data: ArrayBuffer) {
  const g = new THREE.BufferGeometry(), floats = (at: number, size: number) => new THREE.BufferAttribute(new Float32Array(data, at, p.verts * size), size);
  g.setAttribute('position', floats(p.position, 3)); g.setAttribute('normal', floats(p.normal, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(data, p.skinIndex, p.verts * 4), 4));
  g.setAttribute('skinWeight', floats(p.skinWeight, 4));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(data, p.index, p.tris * 3), 1));
  // Fit both detail levels around the ankle. Move sole, upper and the
  // enclosed skin together, fading the adjustment out up the shin.
  if (['boots', 'sole', 'socks', 'skin'].includes(p.kind)) {
    const points = g.getAttribute('position');
    for (let i = 0; i < points.count; i++) {
      const y = points.getY(i);
      if (y >= .17) continue;
      const x = points.getX(i), z = points.getZ(i);
      const ankle = Math.sign(x) * .2246;
      const fit = 1 - THREE.MathUtils.smoothstep(y, .123, .17);
      points.setX(i, x - (x - ankle) * .14 * fit);
      points.setZ(i, z - (z - .0183) * (z < .0183 ? .22 : .07) * fit);
    }
  }
  if (p.uv !== undefined) g.setAttribute('uv', floats(p.uv, 2));
  if (p.color !== undefined) g.setAttribute('color', floats(p.color, 3));
  if (p.fade !== undefined) { // hair too short to stand: how much of the skin it covers, point by point
    const from = new Float32Array(data, p.fade, p.verts), rgba = new Float32Array(p.verts * 4).fill(1);
    for (let i = 0; i < p.verts; i++) rgba[i * 4 + 3] = from[i]!;
    g.setAttribute('color', new THREE.BufferAttribute(rgba, 4));
  }
  if (p.morphs) { g.morphAttributes.position = p.morphs.map((at) => floats(at, 3)); g.morphTargetsRelative = true; }
  return g;
}

/** The first player's part with another face's offsets added to it. */
function moved(base: Body, data: ArrayBuffer, own: Own[string]): Body {
  const g = base.geometry.clone();
  for (const [name, scale] of [['position', DELTA], ['normal', 2 / 32767]] as const) {
    const to = g.getAttribute(name).array as Float32Array, by = new Int16Array(data, own[name], own.verts * 3);
    for (let i = 0; i < to.length; i++) to[i]! += by[i]! * scale;
  }
  return { meta: base.meta, geometry: g };
}

/** For each point of the light face, the nearest point of the fine one, so it can move with it. */
function pairs(light: THREE.BufferGeometry, fine: THREE.BufferGeometry) {
  const a = light.getAttribute('position').array, b = fine.getAttribute('position').array;
  let top = -Infinity;
  for (let i = 1; i < b.length; i += 3) top = Math.max(top, b[i]!);
  const head: number[] = [];
  for (let i = 0; i < b.length / 3; i++) if (b[i * 3 + 1]! > top - 0.4) head.push(i);
  return Int32Array.from({ length: a.length / 3 }, (_, v) => {
    if (a[v * 3 + 1]! < top - 0.35) return -1; // hands and legs are everyone's
    let best = Infinity, at = -1;
    for (const i of head) {
      const d = (b[i * 3]! - a[v * 3]!) ** 2 + (b[i * 3 + 1]! - a[v * 3 + 1]!) ** 2 + (b[i * 3 + 2]! - a[v * 3 + 2]!) ** 2;
      if (d < best) { best = d; at = i; }
    }
    return at;
  });
}

/** The light skin, moved as far as this face's fine skin is from the first player's. */
function followed(light: Body, fine: Body, mine: Body, map: Int32Array): Body {
  const g = light.geometry.clone(), was = fine.geometry.getAttribute('position').array, now = mine.geometry.getAttribute('position').array;
  const to = g.getAttribute('position').array as Float32Array;
  map.forEach((i, v) => { if (i >= 0) for (let k = 0; k < 3; k++) to[v * 3 + k]! += now[i * 3 + k]! - was[i * 3 + k]!; });
  return { meta: light.meta, geometry: g };
}

export async function loadCast(step: (done: number) => void = () => {}): Promise<Cast> {
  // two body files, one pair for each mate and three pictures: each tells the loading line as it lands
  const all = 2 + WHO.flat().length - 1 + 3;
  let done = 0;
  const landed = <T>(x: T) => { step(++done / all); return x; };
  const base = Object.fromEntries(await Promise.all((['near', 'far'] as const).map(async (level) => {
    const [meta, data] = await Promise.all([json<Part[]>(`/players/${level}.json`), bytes(`/players/${level}.bin.gz`)]).then(landed);
    return [level, meta.map((p) => ({ meta: p, geometry: geometry(p, data) }))] as const;
  }))) as Record<Level, Body[]>;
  const [first, ...rest] = WHO.flat();
  const levels = new Map<string, Record<Level, Body[]>>([[first!, base]]);
  const skinOf = (list: Body[]) => list.find((b) => b.meta.kind === 'skin')!;
  const map = pairs(skinOf(base.far).geometry, skinOf(base.near).geometry);
  await Promise.all(rest.map(async (who) => {
    const [own, data] = await Promise.all([json<Own>(`/players/${who}.json`), bytes(`/players/${who}.bin.gz`)]).then(landed);
    const at = (level: Level) => base[level].map((b) => {
      const mine = own[`${level}:${b.meta.kind}`];
      if (!mine) return b;
      if (mine.index === undefined) return moved(b, data, mine);
      return { meta: mine as Part, geometry: geometry(mine as Part, data) };
    });
    const near = at('near'), far = at('far').map((b) => (b.meta.kind === 'skin' ? followed(b, skinOf(base.near), skinOf(near), map) : b));
    levels.set(who, { near, far });
  }));
  const [skin, normal, rough] = await Promise.all([picture('skin', true).then(landed), picture('normal', false).then(landed), picture('rough', false).then(landed)]);
  return { levels, skin, normal, rough };
}

// ---- dust: each point takes what the light figure has at the nearest place on it ----
const nearest = new WeakMap<THREE.BufferGeometry, Uint32Array>();
function matching(of: THREE.BufferGeometry, body: ArrayLike<number>) {
  let map = nearest.get(of);
  if (map) return map;
  const CELL = 0.07, grid = new Map<number, number[]>();
  const key = (x: number, y: number, z: number) => (Math.floor(x / CELL) + 40) * 10000 + (Math.floor(y / CELL) + 10) * 100 + Math.floor(z / CELL) + 40;
  for (let i = 0; i < body.length / 3; i++) {
    const k = key(body[i * 3]!, body[i * 3 + 1]!, body[i * 3 + 2]!);
    (grid.get(k) ?? grid.set(k, []).get(k)!).push(i);
  }
  const at = of.getAttribute('position');
  map = new Uint32Array(at.count);
  for (let v = 0; v < at.count; v++) {
    const x = at.getX(v), y = at.getY(v), z = at.getZ(v);
    let best = Infinity;
    for (let dx = -CELL; dx <= CELL; dx += CELL) for (let dy = -CELL; dy <= CELL; dy += CELL) for (let dz = -CELL; dz <= CELL; dz += CELL)
      for (const i of grid.get(key(x + dx, y + dy, z + dz)) ?? []) {
        const d = (body[i * 3]! - x) ** 2 + (body[i * 3 + 1]! - y) ** 2 + (body[i * 3 + 2]! - z) ** 2;
        if (d < best) { best = d; map[v] = i; }
      }
  }
  nearest.set(of, map);
  return map;
}

/** Add the ground's dust to a material, as much as the `dirt` attribute says, and less on skin. */
function dusty(material: THREE.MeshStandardMaterial, much: number, extra?: (shader: THREE.WebGLProgramParametersWithUniforms) => void, key = '') {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDust = dust;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float dirt; varying float vDirt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDirt = dirt;');
    extra?.(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uDust; varying float vDirt;')
      .replace('#include <roughnessmap_fragment>', `diffuseColor.rgb = mix(diffuseColor.rgb, uDust.rgb, min(0.64, vDirt * uDust.a) * ${much.toFixed(2)});\n#include <roughnessmap_fragment>`);
  };
  material.customProgramCacheKey = () => `small-poles-cast ${much} ${key}`;
  return material;
}

/** The second colour of the kit, the badge and the name, all placed per pixel on the standing
 * figure so they lie in the cloth and bend with it. */
function shirtPaint(p: Part, look: Dressing) {
  const [l, r] = p.sleeves!, v = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);
  const at = p.print!, cut = Math.max(0, PATTERNS.indexOf(look.pattern));
  const crest = look.team ? badge(look.team, look.shirt, look.trim) : null, back = look.team ? lettering(look.name, look.number, look.shirt) : null;
  const extra = (shader: THREE.WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, {
      atL: { value: v(l!.at) }, alongL: { value: v(l!.along) }, atR: { value: v(r!.at) }, alongR: { value: v(r!.along) },
      second: { value: new THREE.Color(look.trim) }, crest: { value: crest }, letters: { value: back },
      crestAt: { value: new THREE.Vector2(at.side * 0.07, at.chest) }, backY: { value: at.back }, cut: { value: cut },
    });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vStand; varying float vFront;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStand = position; vFront = normal.z;');
    const decal = (on: boolean, map: string, uv: string, facing: string) => !on ? '' : `
      { vec2 q = ${uv};
        if (${facing} && all(greaterThan(q, vec2(0.0))) && all(lessThan(q, vec2(1.0)))) {
          vec4 ink = texture2D(${map}, q); diffuseColor.rgb = mix(diffuseColor.rgb, ink.rgb, ink.a); } }`;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vStand; varying float vFront; uniform vec3 atL, alongL, atR, alongR, second;
        uniform sampler2D crest, letters; uniform vec2 crestAt; uniform float backY; uniform int cut;
        float sleeve(vec3 at, vec3 along){ vec3 d = vStand - at; float t = dot(d, along); return step(0.0, t) * step(length(d - along * t), 0.095); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // the same cuts as the light figures wear, in the order of PATTERNS
        float two = cut == 1 ? step(0.0, vStand.x)
          : cut == 2 ? max(sleeve(atL, alongL), sleeve(atR, alongR))
          : cut == 3 ? float((vStand.x > 0.0) != (vStand.y > 1.29))
          : cut == 4 ? step(1.43, vStand.y)
          : cut == 5 ? max(max(sleeve(atL, alongL), sleeve(atR, alongR)), step(1.49, vStand.y) * step(abs(vStand.x), 0.1))
          : cut == 6 ? smoothstep(1.4, 1.1, vStand.y) : 0.0;
        diffuseColor.rgb = mix(diffuseColor.rgb, second, two);` +
        decal(!!crest, 'crest', '(vStand.xy - crestAt) / 0.07 + 0.5', 'vFront > 0.2') +
        decal(!!back, 'letters', 'vec2(-vStand.x, vStand.y - backY) / 0.25 + 0.5', 'vFront < -0.2'))
      // white cloth in full sun stops short of the level that blooms
      .replace('#include <opaque_fragment>', 'outgoingLight *= min(1.0, 0.82 / max(0.001, max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b))));\n#include <opaque_fragment>');
  };
  return dusty(new THREE.MeshStandardMaterial({ color: look.shirt, roughness: 0.85, side: THREE.DoubleSide }), 1, extra, `shirt ${!!crest} ${!!back}`);
}

/** White cloth in full sun stops short of the level that blooms. */
const UNDER_BLOOM = (shader: THREE.WebGLProgramParametersWithUniforms) => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight *= min(1.0, 0.82 / max(0.001, max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b))));\n#include <opaque_fragment>');
};
const std = (color: THREE.ColorRepresentation, roughness: number, much = 1) => dusty(new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide }), much, UNDER_BLOOM);

function material(cast: Cast, p: Part, look: Dressing, tint: THREE.Color, hair: string) {
  switch (p.kind) {
    // a little of its own light, so a face turned from the sun can still be read
    case 'skin': return dusty(new THREE.MeshStandardMaterial({ map: cast.skin, normalMap: cast.normal, roughnessMap: cast.rough, roughness: 1, color: tint, emissive: tint.clone().multiplyScalar(0.07), emissiveMap: cast.skin }), 0.3);
    case 'eyes': return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, emissive: '#2a2522' });
    case 'lash': return new THREE.MeshStandardMaterial({ color: '#100b08', roughness: 0.95, side: THREE.DoubleSide });
    case 'hair': return new THREE.MeshStandardMaterial({ color: hair, roughness: 0.95, side: THREE.DoubleSide });
    case 'beard': return new THREE.MeshStandardMaterial({ color: hair, roughness: 0.9, side: THREE.DoubleSide });
    case 'stubble': return new THREE.MeshStandardMaterial({ color: hair, roughness: 0.95, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    case 'shirt': return shirtPaint(p, look);
    case 'trim': return std(look.trim, 0.85);
    case 'shorts': return std(look.shorts, 0.88);
    case 'socks': return std(look.socks, 0.9);
    case 'boots': return std(look.boots, 0.45, 0.3);
    default: return std('#e8e6e0', 0.6, 0.3); // soles
  }
}

export interface Figure {
  /** Close up: the finer figure, wearing a mood. Otherwise the light one. */
  show(close: boolean, mood?: Mood): void;
  /** The light figure's dust, point for point, after a fall or a new shirt. */
  soil(amount: Float32Array, standing: ArrayLike<number>): void;
  dispose(): void;
}

/** Stand one of the cast in for a light figure. */
export function figure(cast: Cast, person: Person, who: string, look: Dressing): Figure {
  const body = person.root.children[0] as THREE.SkinnedMesh, levels = cast.levels.get(who)!;
  // the light figure stays for its skeleton and its dust, but nothing of it is drawn
  body.material = new THREE.MeshBasicMaterial({ visible: false });
  body.traverse((o) => { if (o !== body && (o as THREE.Mesh).isMesh) o.visible = false; });
  const want = new THREE.Color(look.skin);
  const tint = new THREE.Color().setRGB(Math.min(2, want.r / PAINTED.r), Math.min(2, want.g / PAINTED.g), Math.min(2, want.b / PAINTED.b));
  const tall = TALL.includes(look.style);
  const hair = GREY[who] ?? look.hair;
  const meshes: THREE.SkinnedMesh[] = [], moving: THREE.SkinnedMesh[] = [], bibs: THREE.SkinnedMesh[] = [];
  const make = (level: Level) => {
    const group = new THREE.Group();
    for (const { meta, geometry: shared } of levels[level]) {
      const g = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(shared.attributes)) g.setAttribute(name, a);
      g.setIndex(shared.index); g.morphAttributes = shared.morphAttributes; g.morphTargetsRelative = shared.morphTargetsRelative;
      g.setAttribute('dirt', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count), 1));
      g.userData = { shared, kind: meta.kind };
      const mesh = new THREE.SkinnedMesh(g, material(cast, meta, look, tint, hair));
      mesh.bind(body.skeleton, body.bindMatrix);
      mesh.castShadow = !CLEAN.has(meta.kind) || meta.kind === 'hair';
      mesh.receiveShadow = !CLEAN.has(meta.kind); // shadow on a surface this close to the skin only speckles
      mesh.frustumCulled = false;
      if (g.morphAttributes.position) { mesh.updateMorphTargets(); moving.push(mesh); }
      meshes.push(mesh); group.add(mesh);
      if (look.bib && meta.kind === 'shirt') {
        const over = bib(g, body, { color: look.bib, name: look.name, number: look.number, backY: meta.print!.back });
        bibs.push(over); group.add(over);
      }
    }
    person.root.add(group);
    return group;
  };
  const near = make('near'), far = make('far');
  near.visible = false;
  let crown: THREE.Mesh | null = null;
  if (tall) {
    const head = SHAPES[0]!.joints[BONE_NAMES.indexOf('head')]!;
    const at = levels.near.find((b) => b.meta.kind === 'skin')!.geometry.getAttribute('position');
    const scalp: THREE.Vector3[] = [];
    for (let i = 0; i < at.count; i++) if (at.getY(i) > head[1]! + 0.09) scalp.push(new THREE.Vector3(at.getX(i) - head[0]!, at.getY(i) - head[1]!, at.getZ(i) - head[2]!));
    const shape = hairStyle(look.style, scalp);
    if (shape) {
      crown = new THREE.Mesh(shape, new THREE.MeshStandardMaterial({ color: hair, roughness: 0.95 }));
      crown.castShadow = true;
      person.bones.head.add(crown);
    }
  }
  return {
    show(close, mood) {
      near.visible = close; far.visible = !close;
      if (close && mood) for (const m of moving) m.morphTargetInfluences!.splice(0, 4, mood.blink, mood.shout, mood.grin, mood.dismay);
    },
    soil(amount, standing) {
      for (const m of meshes) {
        const kind = m.geometry.userData.kind as string;
        if (CLEAN.has(kind)) continue;
        const map = matching(m.geometry.userData.shared, standing), to = m.geometry.getAttribute('dirt') as THREE.BufferAttribute;
        const out = to.array as Float32Array;
        for (let i = 0; i < out.length; i++) out[i] = kind === 'skin' && m.geometry.getAttribute('position').getY(i) > 1.5 ? 0 : amount[map[i]!]!;
        to.needsUpdate = true;
      }
    },
    dispose() {
      for (const m of meshes) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
      crown?.geometry.dispose();
      for (const m of bibs) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
    },
  };
}
