// Realistic-proportioned, skinned people built from MakeHuman's CC0 base mesh
// (see scripts/build-people.mjs). Kits and skin are painted per person, and the
// movement is animated in code.
import * as THREE from 'three';
import { bib } from './bib';
import { CLIPS, type Clip } from './motion-data';
import { BONE_NAMES, BONE_PARENT, SHAPES } from './people-data';
import { subdivide, type Mesh as Raw } from './subdivide';
import { collarHeight, tailor } from './tailoring';
import { footballBoot } from './boots';
import { hairStyle, print } from './hair';
import { badge, lettering } from './badges';
import { FACES, type Hair } from './look';
import { PATTERNS, type Pattern } from '../kits';
import { dust, soil } from './dirt';
import { athlete, eyeball, scalpHair, skinMap, PAINTED, type Athlete } from './athlete';
import type { Mood } from './faces';

export type Bone = (typeof BONE_NAMES)[number];
export const SKINS = ['#6b3f27', '#7c4a2d', '#56321f', '#8b5a38', '#63391f'];
export type Shape = 'player' | 'elder' | 'woman';
export interface Look { pattern?: Pattern; trim?: string; shirt: string; shorts: string; skin: string; shoes?: string; socks?: string; hair?: string; shape?: Shape; far?: boolean; bib?: string; wear?: Wear; style?: Hair; face?: number; number?: number; name?: string; team?: string; extra?: number; beard?: number }

/** Street clothes, as each comes out of the house: how long the sleeves and the legs are. */
export interface Wear { sleeves: 'long' | 'tee' | 'none'; legs: 'long' | 'short' }

const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

interface Parts {
  position: THREE.BufferAttribute; normal: THREE.BufferAttribute; skinIndex: THREE.BufferAttribute;
  skinWeight: THREE.BufferAttribute; index: THREE.BufferAttribute; region: Uint8Array; ao: Float32Array; hairTop: number; surface: THREE.BufferAttribute;
  extra?: number; // an accessory: see EXTRAS in look.ts
  athlete?: Athlete; // the full figure: see athlete.ts
}
const cache = new Map<string, Parts>();
let fine = false;
/** Computers subdivide heads; phones keep the lighter mesh to stay smooth. */
export function setDetail(whole: boolean) { if (whole !== fine) { fine = whole; cache.clear(); } }

function parts(shape: Shape, lod: number): Parts {
  const key = shape + lod;
  let p = cache.get(key);
  if (!p) {
    const data = SHAPES.find((s) => s.name === shape)!, l = data.lods[lod];
    let m: Raw = {
      position: Array.from(new Int16Array(bytes(l.p).buffer), (x) => x / 10000),
      normal: Array.from(new Int8Array(bytes(l.n).buffer), (x) => x / 127),
      bone: Array.from(bytes(l.b)),
      weight: Array.from(bytes(l.w), (x) => x / 255),
      region: Array.from(bytes(l.r)),
      ao: Array.from(bytes(l.o), (x) => x / 255),
      index: Array.from(new Uint16Array(bytes(l.i).buffer)),
    };
    even(m, shape === 'player');
    const near = lod === 0 && data.lods.length > 1;
    if (near && fine) {
      const neck = data.joints[BONE_NAMES.indexOf('head')][1] - 0.05, at = m.position;
      m = subdivide(m, (a, b, c) => [a, b, c].every((v) => at[v * 3 + 1] > neck));
    }
    // the baked shading was worked out ray by ray at each point, which leaves blotches: even it out
    m = { ...m, ao: soften(m, 4) };
    // Blend less widely between chest and upper arm, or a raised arm drags the whole shirt up with it.
    for (let v = 0; v < m.weight.length; v += 4) {
      const arm = [0, 1, 2, 3].some((k) => m.weight[v + k] > 0 && (m.bone[v + k] === 5 || m.bone[v + k] === 8));
      if (!arm) continue;
      let all = 0;
      for (let k = 0; k < 4; k++) all += m.weight[v + k] = m.weight[v + k] ** 2.2;
      for (let k = 0; k < 4; k++) m.weight[v + k] /= all || 1;
    }
    p = {
      position: new THREE.BufferAttribute(Float32Array.from(m.position), 3),
      normal: new THREE.BufferAttribute(Float32Array.from(m.normal), 3),
      skinIndex: new THREE.BufferAttribute(Uint16Array.from(m.bone), 4),
      skinWeight: new THREE.BufferAttribute(Float32Array.from(m.weight), 4),
      index: new THREE.BufferAttribute(m.position.length / 3 > 65535 ? Uint32Array.from(m.index) : Uint16Array.from(m.index), 1),
      region: Uint8Array.from(m.region),
      hairTop: m.region.reduce((top, r, i) => (r === 5 ? Math.max(top, m.position[i * 3 + 1]) : top), 0),
      ao: Float32Array.from(m.ao),
      // per vertex: how rough the surface is, and whether light passes into it (skin)
      surface: new THREE.BufferAttribute(Float32Array.from(m.region.flatMap((r) => [[0.62, 1], [0.86, 0], [0.9, 0], [0.92, 0], [0.45, 0], [0.8, 0], [0.4, 1], [0.15, 0], [0.1, 0]][r])), 2),
    };
    cache.set(key, p);
  }
  return p;
}

/**
 * Straighten the edges where one region meets another (collar, sleeves, hems, waist, sock tops,
 * hairline), which the thinning left jagged, and soften the creases in the surface's shading.
 */
function even(m: Raw, player: boolean) {
  const id = new Map<string, number>(), of: number[] = [], copies: number[][] = [];
  for (let v = 0; v < m.region.length; v++) {
    const key = m.position.slice(v * 3, v * 3 + 3).map((x) => x.toFixed(4)).join();
    if (!id.has(key)) { id.set(key, id.size); copies.push([]); }
    of.push(id.get(key)!); copies[id.get(key)!]!.push(v);
  }
  const edges = new Map<string, Set<number>>(), next = copies.map(() => new Set<number>());
  for (let i = 0; i < m.index.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const u = m.index[i + k]!, v = m.index[i + ((k + 1) % 3)]!, a = of[u]!, b = of[v]!;
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      (edges.get(key) ?? edges.set(key, new Set()).get(key)!).add(m.region[u]!);
      next[a]!.add(b); next[b]!.add(a);
    }
  const hem = copies.map(() => new Set<number>());
  for (const [key, regions] of edges)
    if (regions.size > 1) { const [a, b] = key.split(',').map(Number) as [number, number]; hem[a]!.add(b); hem[b]!.add(a); }
  // eyes are their own little shapes: leave them be
  const eye = (i: number) => m.region[copies[i]![0]!]! >= 7;
  let at = copies.map((c) => [0, 1, 2].map((k) => m.position[c[0]! * 3 + k]!));
  for (let pass = 0; pass < 4; pass++)
    at = at.map((p, i) => (hem[i]!.size === 2 && !eye(i) ? p.map((x, k) => x * 0.5 + [...hem[i]!].reduce((s, j) => s + at[j]![k]!, 0) / 4) : p));
  // Project both sides of each cut onto a continuous curve. Keep the
  // nearest row on either side from crossing the seam when it moves.
  if (player) copies.forEach((vertices, i) => {
    const [x, y, z] = at[i];
    const waist = Math.abs(y - 1.01) < .034 && Math.abs(x) < .21;
    const collar = y > 1.51 && y < 1.59 && Math.abs(x) < .115;
    if (!waist && !collar) return;
    const edge = waist ? 1.009 + .003 * (x / .18) ** 2
      : collarHeight(z);
    const shirt = vertices.some(v => m.region[v] === 1);
    const other = vertices.some(v => m.region[v] === (waist ? 2 : 0));
    if (!shirt && !other) return;
    const above = shirt === waist;
    at[i][1] = shirt && other ? edge : above ? Math.max(y, edge + .002) : Math.min(y, edge - .002);
    // Bind both sides to the same torso bones, including the ribbed band.
    // Different shoulder and thigh weights otherwise pull the edge into points.
    const offset = at[i][1] - edge;
    if (Math.abs(offset) > (waist ? .015 : .022)) return;
    const lower = waist ? BONE_NAMES.indexOf('pelvis') : BONE_NAMES.indexOf('chest');
    const upper = waist ? BONE_NAMES.indexOf('spine') : BONE_NAMES.indexOf('neck');
    const mix = .45 + offset * 13;
    for (const v of vertices) {
      m.bone.splice(4 * v, 4, lower, upper, 0, 0);
      m.weight.splice(4 * v, 4, 1 - mix, mix, 0, 0);
    }
  });
  const normal = copies.map((c) => [0, 1, 2].map((k) => c.reduce((s, v) => s + m.normal[v * 3 + k]!, 0) / c.length));
  copies.forEach((c, i) => {
    const n = [0, 1, 2].map((k) => normal[i]![k]! * 0.5 + [...next[i]!].reduce((s, j) => s + normal[j]![k]!, 0) / (next[i]!.size || 1) * 0.5);
    const long = Math.hypot(...n) || 1;
    for (const v of c) for (let k = 0; k < 3; k++) { m.position[v * 3 + k] = at[i]![k]!; if (!eye(i)) m.normal[v * 3 + k] = n[k]! / long; }
  });
}

/** Average the shading with its neighbours, copies of one point (at seams) counting as one. */
function soften(m: Raw, passes: number): number[] {
  const id = new Map<string, number>(), of: number[] = [];
  for (let v = 0; v < m.region.length; v++) {
    const key = m.position.slice(v * 3, v * 3 + 3).map((x) => x.toFixed(4)).join();
    if (!id.has(key)) id.set(key, id.size);
    of.push(id.get(key)!);
  }
  const next = Array.from({ length: id.size }, () => new Set<number>());
  for (let i = 0; i < m.index.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const a = of[m.index[i + k]!]!, b = of[m.index[i + ((k + 1) % 3)]!]!;
      next[a]!.add(b); next[b]!.add(a);
    }
  let value = new Array<number>(id.size).fill(0);
  const seen = new Array<number>(id.size).fill(0);
  m.ao.forEach((a, v) => { value[of[v]!]! += a; seen[of[v]!]!++; });
  value = value.map((a, i) => a / (seen[i] || 1));
  for (let p = 0; p < passes; p++) value = value.map((a, i) => (next[i]!.size ? a * 0.4 + ([...next[i]!].reduce((s, j) => s + value[j]!, 0) / next[i]!.size) * 0.6 : a));
  return m.ao.map((_, v) => value[of[v]!]!);
}

/**
 * One material for every body. Roughness differs by surface (skin, cloth, boots, eyes), cloth
 * gets a fine procedural grain, and skin gets a cheap stand-in for subsurface scattering:
 * warm light wrapping round the edges, as if some passed through.
 */
const skinMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
skinMaterial.onBeforeCompile = (shader) => {
  if (shader.uniforms) shader.uniforms.uDust = dust;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec2 bodyKind; attribute vec4 kitTrim; attribute float dirt; varying float vDirt; varying vec2 vSurface; varying vec3 vBody; varying vec4 vTrim;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurface = bodyKind; vBody = position; vTrim = kitTrim; vDirt = dirt;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      varying vec2 vSurface; varying vec3 vBody; varying vec4 vTrim;
      uniform vec4 uDust; varying float vDirt;
      float grain(vec3 p){ return fract(sin(dot(floor(p), vec3(12.99, 78.23, 37.72))) * 43758.55); }
      // where a football shirt and shorts crease, on the standing figure: -1 valley .. 1 ridge.
      // Broken noise, never a repeating wave: a regular one reads as stripes on the shirt.
      float lump(vec3 p){
        vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        #define H(o) fract(sin(dot(i + o, vec3(127.1, 311.7, 74.7))) * 43758.55)
        return mix(mix(mix(H(vec3(0,0,0)), H(vec3(1,0,0)), f.x), mix(H(vec3(0,1,0)), H(vec3(1,1,0)), f.x), f.y),
                   mix(mix(H(vec3(0,0,1)), H(vec3(1,0,1)), f.x), mix(H(vec3(0,1,1)), H(vec3(1,1,1)), f.x), f.y), f.z) * 2.0 - 1.0;
      }
      float fold(vec3 p){
        float x = abs(p.x);
        // long creases lying roughly across the body, wandering as they go
        vec3 q = p + vec3(0.0, lump(p * 11.0) * 0.05 + x * 0.25, 0.0);
        float across = lump(q * vec3(9.0, 34.0, 9.0));
        // gathered above the hem, pulled from under the arms, quiet across the chest and back
        float waist = smoothstep(0.97, 1.03, p.y) * smoothstep(1.22, 1.08, p.y);
        float pit = smoothstep(0.17, 0.03, length(vec2(x - 0.16, p.y - 1.35)));
        float shorts = smoothstep(0.66, 0.74, p.y) * smoothstep(0.97, 0.88, p.y);
        float f = across * (0.3 + 0.9 * waist + 0.5 * shorts) + pit * lump((p + vec3(0.0, x, 0.0)) * vec3(12.0, 55.0, 12.0));
        // too small on screen to draw: fade out rather than shimmer
        return clamp(f, -1.0, 1.0) * clamp(1.6 - length(fwidth(p)) * 55.0, 0.0, 1.0);
      }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      // the second colour of the kit, cut crisp across the shirt whatever the mesh (only shirt cloth differs in vTrim)
      int cut = int(vTrim.w + 0.5);
      float second = cut == 1 ? step(0.0, vBody.x)
        : cut == 2 ? step(0.2, abs(vBody.x))
        : cut == 3 ? float((vBody.x > 0.0) != (vBody.y > 1.29))
        : cut == 4 ? step(1.43, vBody.y)
        : cut == 5 ? max(step(0.285, abs(vBody.x)), step(1.49, vBody.y) * step(abs(vBody.x), 0.1))
        : cut == 6 ? smoothstep(1.4, 1.1, vBody.y) : 0.0;
      diffuseColor.rgb = mix(diffuseColor.rgb, vTrim.rgb, second);
      if (cut == 8) {
        // Clip the cuff across the forearm, independent of the wrist topology.
        vec3 arm = vec3(abs(vBody.x), vBody.yz) - vec3(.3686, 1.255, .0198);
        float t = dot(arm, normalize(vec3(.1458, -.1415, .2123)));
        if (t < .275) diffuseColor.rgb = vTrim.rgb * (t > .252 ? .5 : 1.0);
      }
      if (cut == 9) { // a boot: dark sole, pale laces over the instep, a flash along the side
        float laces = step(abs(vTrim.x), 0.55) * step(0.42, vTrim.y) * step(vTrim.y, 0.74) * step(0.055, vTrim.z) * step(fract(vTrim.y * 12.0), 0.5);
        float flash = step(0.62, abs(vTrim.x)) * step(0.028, vTrim.z - vTrim.y * 0.035) * step(vTrim.z - vTrim.y * 0.035, 0.044);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.78, 0.72), max(laces, flash));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.025, 0.022, 0.02), step(vTrim.z, 0.024));
      }`)
    // dust from falls and slides, speckled, never so thick that the team's colour is lost
    .replace('#include <color_fragment>', `#include <color_fragment>
      float dusty = min(0.64, vDirt * uDust.a) * (0.9 + 0.1 * grain(vBody * 260.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, uDust.rgb, dusty);
      diffuseColor.rgb *= 1.0 + (1.0 - vSurface.y) * min(0.0, fold(vBody)) * 0.08; // shade in the valleys`)
    .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1.0 + (1.0 - vSurface.y) * 0.05 * (grain(vBody * 210.0) - 0.5);')
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      // cloth has a weave: tilt the normal by the slope of the grain
      vec3 thread = vBody * 140.0; float here = grain(thread);
      vec3 weave = vec3(grain(thread + vec3(1,0,0)), grain(thread + vec3(0,1,0)), grain(thread + vec3(0,0,1))) - here;
      normal = normalize(normal + weave * 0.035 * (1.0 - vSurface.y));
      // folds, as a height over the cloth: the light then falls on them from wherever it is
      {
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
        float high = fold(vBody) * 0.006 * (1.0 - vSurface.y);
        vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
        float det = dot(sx, r1);
        vec3 slope = sign(det) * (dFdx(high) * r1 + dFdy(high) * r2);
        normal = normalize(abs(det) * normal - slope);
      }`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurface.x;')
    .replace('#include <opaque_fragment>', `// white cloth in full sun stops short of the level that blooms
      if (vSurface.y < 0.5) outgoingLight *= min(1.0, 0.82 / max(0.001, max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b))));
      #include <opaque_fragment>`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.0);
      totalEmissiveRadiance += vSurface.y * diffuseColor.rgb * vec3(0.55, 0.16, 0.08) * (0.18 + rim);`);
};
skinMaterial.customProgramCacheKey = () => 'small-posts-body';
/**
 * The full figure's material: the same cloth, dust and sweat, with the painted skin laid over each
 * player's own tone and a scatter of small triangles rising from the hem, as the close-up kit has.
 */
const athleteMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
athleteMaterial.onBeforeCompile = (shader, renderer) => {
  skinMaterial.onBeforeCompile(shader, renderer);
  const tone = new THREE.Color(PAINTED);
  if (shader.uniforms) { shader.uniforms.skinMap = { value: skinMap }; shader.uniforms.painted = { value: new THREE.Vector3(tone.r, tone.g, tone.b) }; }
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec2 skinUv; attribute float shirt; varying vec2 vSkinUv; varying float vShirt;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkinUv = skinUv; vShirt = shirt;');
  shader.fragmentShader = shader.fragmentShader
    .replace('vec3(0.55, 0.16, 0.08)', 'vec3(0.3, 0.11, 0.07)')
    .replace('#include <common>', '#include <common>\nuniform sampler2D skinMap; uniform vec3 painted; varying vec2 vSkinUv; varying float vShirt;')
    // the kit's second colour belongs to the shirt, never to the skin
    .replace('diffuseColor.rgb = mix(diffuseColor.rgb, vTrim.rgb, second);', 'diffuseColor.rgb = mix(diffuseColor.rgb, vTrim.rgb, second * step(0.5, vShirt));')
    .replace('#include <color_fragment>', `#include <color_fragment>
      if (vSurface.y > 0.5) diffuseColor.rgb *= texture2D(skinMap, vSkinUv).rgb / painted;
      #ifndef USE_MAP
      if (vShirt > 0.5) {
        vec2 g = vec2(vBody.x + 0.35 * vBody.z, vBody.y) / vec2(0.034, 0.030); g.x += 0.5 * floor(g.y);
        vec2 cell = floor(g), within = fract(g); float half_ = step(within.x, within.y);
        float pick = fract(sin(dot(vec3(cell, half_), vec3(12.99, 78.23, 37.72))) * 43758.55);
        float low = smoothstep(1.34, 1.05, vBody.y);
        if (pick < low * low * 0.9) diffuseColor.rgb = fract(pick * 7.31) < 0.6 ? mix(vTrim.rgb, vec3(0.9), 0.12) : diffuseColor.rgb * 0.3;
      }
      #endif`);
};
athleteMaterial.customProgramCacheKey = () => 'small-posts-athlete';
const SAND = new THREE.Color('#b9824f');

/** Cut trousers loose: the lower legs stand off the skin, or they read as tights. */
function loosen(p: Parts, position: THREE.BufferAttribute) {
  for (let i = 0; i < p.region.length; i++) {
    const r = p.region[i], x = p.position.getX(i), y = p.position.getY(i);
    if ((r !== 0 && r !== 3) || (Math.abs(x) >= 0.2 && y >= 0.88) || y >= 0.8) continue;
    const off = 0.024 * THREE.MathUtils.smoothstep(y, 0.07, 0.16);
    position.setXYZ(i, position.getX(i) + p.normal.getX(i) * off, y, position.getZ(i) + p.normal.getZ(i) * off);
  }
}

/** How far down the forearm a point on the arm is, past the elbow. */
function along(x: number, y: number, z: number) {
  const ex = 0.3686, ey = 1.255, ez = 0.0198, ax = 0.1458, ay = -0.1415, az = 0.2123;
  return ((Math.abs(x) - ex) * ax + (y - ey) * ay + (z - ez) * az) / Math.hypot(ax, ay, az);
}

function colours(p: Parts, look: Look): { color: THREE.BufferAttribute; trim: THREE.BufferAttribute; surface: THREE.BufferAttribute; position: THREE.BufferAttribute } {
  // long trousers, long sleeves and vests: the same body, with cloth painted over skin or the other way
  const wear = look.wear, surface = wear ? p.surface.clone() : p.surface;
  const position = wear?.legs === 'long' ? p.position.clone() : p.position;
  const list = [look.skin, look.shirt, look.shorts, look.socks ?? '#e9e4d8', look.shoes ?? '#23232a', look.hair ?? '#140d09', '#5a2e26', '#d9d2c6', '#1b0f09'].map((c) => new THREE.Color(c));
  const out = new Float32Array(p.region.length * 3), c = new THREE.Color();
  const trim = new Float32Array(p.region.length * 4), second = new THREE.Color(look.trim ?? look.shirt);
  const cut = Math.max(0, PATTERNS.indexOf(look.pattern ?? 'plain'));
  const boot = [new THREE.Box3(), new THREE.Box3()], at = new THREE.Vector3();
  const full = p.athlete, beard = full && beardOf(look);
  p.region.forEach((r, i) => r === 4 && boot[p.position.getX(i) > 0 ? 1 : 0]!.expandByPoint(at.fromBufferAttribute(p.position, i)));
  for (let i = 0; i < p.region.length; i++) {
    const x = p.position.getX(i), y = p.position.getY(i), z = p.position.getZ(i);
    let r = p.region[i]!;
    if (wear && full) {
      // by the bone each point follows: 5, 8 upper arms; 6, 9 forearms; 11, 12, 14, 15 legs
      const bone = full.bone[i]!, upper = bone === 5 || bone === 8, fore = bone === 6 || bone === 9;
      if (wear.legs === 'long' && (r === 0 || r === 3) && bone >= 11 && bone % 3 !== 1) { r = 2; surface.setXY(i, 0.9, 0); }
      else if (r === 0 && ((wear.sleeves === 'tee' && upper && down(p, x, y, z, bone) < 0.55) || (wear.sleeves === 'long' && (upper || (fore && down(p, x, y, z, bone) < 0.9))))) { r = 1; surface.setXY(i, 0.86, 0); }
    } else if (wear) {
      const arm = Math.abs(x) >= 0.2 && y >= 0.88;
      if (wear.legs === 'long' && (r === 0 || r === 3) && !arm && y < 1) { r = 2; surface.setXY(i, 0.9, 0); }
      else if (wear.sleeves === 'long' && r === 0 && arm && along(x, y, z) < 0.275) { r = 1; surface.setXY(i, 0.86, 0); }
      else if (wear.sleeves === 'none' && r === 1 && Math.abs(x) > 0.205 && y > 1.2) { r = 0; surface.setXY(i, 0.62, 1); }
    }
    const noise = Math.abs(Math.sin(x * 91.7 + y * 47.3 + z * 63.1) * 43758.5) % 1;
    // shade the undersides (chin, arms, hems) so bodies read as round, not flat
    const ao = p.ao[i];
    // no speckle on skin, only a trace of unevenness in cloth; gentler shading on skin than on kit
    c.copy(list[r]).multiplyScalar(r === 7 || r === 8 ? 0.85 : r === 0 || r === 6 ? 0.55 + 0.45 * ao : (0.99 + noise * 0.02) * (0.35 + 0.65 * ao));
    if (r === 5 && look.style === 'Skin fade') c.lerp(list[0], Math.max(0, Math.min(1, (p.hairTop - y - 0.035) / 0.05))); // fades into the skin at the sides
    if (r === 5 && look.style === 'Waves') c.multiplyScalar(1 + 0.9 * Math.max(0, Math.sin((z * 1.6 + Math.abs(x)) * 260)));
    if (r >= 2 && r <= 4) c.lerp(SAND, Math.max(0, 0.7 - y) * (0.2 + noise * 0.15) * (r === 4 ? 0.35 : 1)); // sand on socks, a little on boots
    if (beard && r === 0) {
      const [jaw, moustache, chin] = [full!.hair[i * 4 + 1]! / 255, full!.hair[i * 4 + 2]! / 255, full!.hair[i * 4 + 3]! / 255];
      c.lerp(BEARD, Math.min(0.92, Math.max(jaw * beard[0], moustache * beard[1], chin * beard[2])));
    }
    out.set([c.r, c.g, c.b], i * 3);
    if (r === 1) c.copy(second).multiplyScalar((0.96 + noise * 0.08) * (0.35 + 0.65 * ao));
    if (r === 4) { // across (-1..1), heel to toe (0..1), height above the sole
      const b = boot[x > 0 ? 1 : 0]!;
      trim.set([((x - b.min.x) / (b.max.x - b.min.x)) * 2 - 1, (z - b.min.z) / (b.max.z - b.min.z), y - b.min.y, 9], i * 4);
    } else trim.set([c.r, c.g, c.b, cut], i * 4);
  }
  if (wear?.legs === 'long') loosen(p, position);
  return { color: new THREE.BufferAttribute(out, 3), trim: new THREE.BufferAttribute(trim, 4), surface, position };
}

const BEARD = new THREE.Color('#120b08');
/** How dark the jaw, moustache and chin are, for the beard chosen (see BEARDS) or else the face's own. */
function beardOf(look: Look): [number, number, number] {
  const own: [number, number, number] = [2, 3, 4, 5, 8, 9, 11, 12, 14, 15].includes(look.face ?? 0) ? [0.2, 0.6, 0.55] : [0, 0, 0];
  return ([own, [0, 0, 0], [0.45, 0.5, 0.5], [0, 0.85, 0.92], [0.92, 0.9, 0.92]] as [number, number, number][])[look.beard ?? 0] ?? own;
}

/** How far along an arm bone a point is: 0 at its start, 1 at the next joint. */
function down(p: Parts, x: number, y: number, z: number, bone: number) {
  const a = p.athlete!.shape.joints[bone]!, b = p.athlete!.shape.joints[bone + 1]!;
  const d = [b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!];
  return ((x - a[0]!) * d[0]! + (y - a[1]!) * d[1]! + (z - a[2]!) * d[2]!) / (d[0]! ** 2 + d[1]! ** 2 + d[2]! ** 2);
}

/** The full figure's parts, in the shape the rest of this file expects. */
const athletes = new WeakMap<Athlete, Parts>();
function fullParts(a: Athlete): Parts {
  let p = athletes.get(a);
  if (!p) {
    p = {
      position: a.position, normal: a.normal, skinIndex: a.skinIndex, skinWeight: a.skinWeight, index: a.index,
      region: a.region, ao: a.ao, hairTop: 0, athlete: a,
      // skin a little glossier than the light figures', as it is close up
      surface: new THREE.BufferAttribute(Float32Array.from(Array.from(a.region).flatMap((r) => [[0.6, 1], [0.86, 0], [0.9, 0], [0.92, 0], [0.45, 0]][r]!)), 2),
    };
    athletes.set(a, p);
  }
  return p;
}

export interface Person {
  root: THREE.Group;
  bones: Record<Bone, THREE.Bone>;
  rest: Record<Bone, THREE.Quaternion>; // arms brought down from the modelling pose
  height: number;
  hips: number;
  chestAt: THREE.Vector3; // where the chest bone rests
}

// Shared rest-space folds, animated before skinning. The waistband,
// lettering and neckline remain pinned to the underlying body.
const ripples = new WeakMap<Parts, THREE.BufferAttribute[]>();
function shirtFolds(p: Parts) {
  const cached = ripples.get(p);
  if (cached) return cached;
  const waves = [0, Math.PI / 2].map(phase => {
    const delta = new THREE.BufferAttribute(new Float32Array(3 * p.region.length), 3);
    p.region.forEach((r, i) => {
      const y = p.position.getY(i);
      // Both envelopes vanish before the shared seams.
      const u = r === 1 ? (y - 1.025) / .23 : r === 2 ? (y - .715) / .19 : 0;
      if (u <= 0 || u >= 1) return;
      const x = p.position.getX(i);
      const envelope = Math.sin(Math.PI * u) ** 2;
      const lift = .005 * envelope * Math.sin(47*y + 12*x + (r === 2 ? -phase : phase));
      delta.setXYZ(i, lift * p.normal.getX(i), 0, lift * p.normal.getZ(i));
    });
    return delta;
  });
  ripples.set(p, waves);
  return waves;
}

export function person(look: Look): Person {
  const full = !look.far && (look.shape ?? 'player') === 'player' ? athlete(look.face ?? 0) : null;
  const shape: Figure = full?.shape ?? SHAPES.find((s) => s.name === (look.shape ?? 'player'))!;
  const p = full ? fullParts(full) : parts(shape.name as Shape, look.far && (shape.lods?.length ?? 0) > 1 ? 1 : 0);
  const geometry = new THREE.BufferGeometry();
  for (const key of ['position', 'normal', 'skinIndex', 'skinWeight'] as const) geometry.setAttribute(key, p[key]);
  const paintwork = colours(p, look);
  geometry.setAttribute('color', paintwork.color);
  geometry.setAttribute('position', paintwork.position);
  geometry.setAttribute('kitTrim', paintwork.trim);
  geometry.setAttribute('bodyKind', paintwork.surface);
  geometry.setAttribute('dirt', new THREE.BufferAttribute(new Float32Array(p.region.length), 1));
  geometry.setIndex(p.index);
  if (full) {
    geometry.setAttribute('skinUv', full.skinUv);
    geometry.setAttribute('shirt', new THREE.BufferAttribute(Float32Array.from(paintwork.surface.array).filter((_, i) => i % 2 === 0).map((x) => (Math.abs(x - 0.86) < 0.001 ? 1 : 0)), 1));
  }

  const bones = {} as Person['bones'];
  const rest = {} as Person['rest'];
  const list = BONE_NAMES.map((name, i) => {
    const bone = new THREE.Bone();
    bone.name = name;
    const at = shape.joints[i], up = BONE_PARENT[i] < 0 ? [0, 0, 0] : shape.joints[BONE_PARENT[i]];
    bone.position.set(at[0] - up[0], at[1] - up[1], at[2] - up[2]);
    bones[name] = bone;
    rest[name] = new THREE.Quaternion();
    return bone;
  });
  list.forEach((bone, i) => BONE_PARENT[i] >= 0 && list[BONE_PARENT[i]].add(bone));

  for (const [upper, lower] of [['armL', 'foreL'], ['armR', 'foreR']] as const) {
    const a = shape.joints[BONE_NAMES.indexOf(upper)], b = shape.joints[BONE_NAMES.indexOf(lower)];
    const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    rest[upper].setFromUnitVectors(dir, new THREE.Vector3(Math.sign(dir.x) * 0.1, -1, 0).normalize());
    // the elbow too: hang the forearm almost straight, a touch forward, as a relaxed arm does
    const w = shape.joints[BONE_NAMES.indexOf(lower) + 1];
    const fore = new THREE.Vector3(w[0] - b[0], w[1] - b[1], w[2] - b[2]).normalize();
    const hang = new THREE.Vector3(Math.sign(dir.x) * 0.06, -1, 0.1).normalize().applyQuaternion(rest[upper].clone().invert());
    rest[lower].setFromUnitVectors(fore, hang);
  }

  if (full) {
    // two for the folds of the shirt, as ever, then blink, shout, grin and dismay
    geometry.morphTargetsRelative = true;
    geometry.morphAttributes.position = [...(look.number ? shirtFolds(p) : noFolds(p)), ...full.moods];
  } else if (shape.name === 'player' && look.number && !look.far) {
    geometry.morphTargetsRelative = true;
    geometry.morphAttributes.position = shirtFolds(p);
  }
  const mesh = new THREE.SkinnedMesh(geometry, full ? athleteMaterial : skinMaterial);
  mesh.add(list[0]);
  mesh.bind(new THREE.Skeleton(list));
  mesh.castShadow = true; mesh.receiveShadow = true;
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  root.add(mesh);
  if (shape.name === 'woman') {
    // braids gathered at the back
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), new THREE.MeshStandardMaterial({ color: look.hair ?? '#140d09', roughness: 0.9 }));
    bun.position.set(0, shape.height - shape.joints[4][1] - 0.07, -0.1);
    bones.head.add(bun);
  }
  root.userData.region = p.region;
  const person = { root, bones, rest, height: shape.height, hips: shape.joints[0][1], chestAt: new THREE.Vector3(...(shape.joints[BONE_NAMES.indexOf('chest')] as [number, number, number])) };
  if (shape.name === 'player' && !look.far && look.shoes && look.number) {
    // Tuck the original painted shoe inside the rigid shell. Keep the sock seam
    // in place and clone the attributes so spectators retain the shared base mesh.
    const position = p.position.clone(), joints = p.skinIndex.clone(), weights = p.skinWeight.clone();
    for (let i = 0; i < p.region.length; i++) {
      if (p.region[i] !== 4 && p.region[i] !== 3) continue;
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      const foot = BONE_NAMES.indexOf(x > 0 ? 'footL' : 'footR');
      const centre = shape.joints[foot][0] + Math.sign(x) * 0.008;
      // Keep the sock inside the knit collar through ankle flexion. Collapse
      // the painted toes toward the midfoot underneath the new low upper.
      const sock = p.region[i] === 3;
      const blend = sock ? 1 - THREE.MathUtils.smoothstep(y, 0.098, 0.155) : 1;
      if (!blend) continue;
      const toe = THREE.MathUtils.smoothstep(z, 0.058, 0.095);
      const ankleY = Math.min(y, 0.101);
      const targetY = sock ? Math.max(0.052, y - 0.018) : THREE.MathUtils.lerp(0.027 + ankleY * .29, 0.024, toe);
      const targetZ = sock ? 0.012 + (z - 0.014) * .57 : 0.017 + (z - 0.014) * .43;
      position.setXYZ(i, x + (centre - x) * blend * (sock ? .32 : .69),
        THREE.MathUtils.lerp(y, targetY, blend), THREE.MathUtils.lerp(z, targetZ, blend));
      if (blend === 1) {
        joints.setXYZW(i, foot, 0, 0, 0);
        weights.setXYZW(i, 1, 0, 0, 0);
      }
    }
    geometry.setAttribute('position', position);
    geometry.setAttribute('skinIndex', joints);
    geometry.setAttribute('skinWeight', weights);
    tailor(mesh, p.region, look);
    bones.footL.add(footballBoot(look.shoes, 1));
    bones.footR.add(footballBoot(look.shoes, -1));
  }
  if (!look.far) dressHead(person, p, shape, look);
  // added to the body itself, so it is hidden with it when a close-up figure stands in
  if (look.bib && !look.far) {
    const body = root.children[0] as THREE.SkinnedMesh;
    body.add(bib(body.geometry, body, { color: look.bib, name: look.name ?? '', number: look.number ?? 0, backY: person.chestAt.y + 0.095 }, (i) => p.region[i] === 1));
  }
  if (look.extra) accessories(person, shape, look.extra);
  if (full) {
    // in play, fewer triangles and a still face; close up, everything
    root.userData.swap = (close: boolean, mood?: Mood) => {
      const index = close ? full.index : full.far;
      if (geometry.index !== index) geometry.setIndex(index);
      if (mood) mesh.morphTargetInfluences!.splice(2, 4, mood.blink, mood.shout, mood.grin, mood.dismay);
    };
  }
  pose(person, {});
  return person;
}

const unmoving = new WeakMap<Parts, THREE.BufferAttribute[]>();
/** Folds that do nothing, for a shirt with no number. */
function noFolds(p: Parts) {
  let s = unmoving.get(p);
  if (!s) { const none = new THREE.BufferAttribute(new Float32Array(3 * p.region.length), 3); unmoving.set(p, (s = [none, none])); }
  return s;
}

/** What `person` needs to know of a figure's build. */
interface Figure { name: string; height: number; joints: number[][]; lods?: readonly unknown[] }

/** Wrist bands, the captain's armband and ankle tape: a short sleeve round a limb. */
function accessories(person: Person, shape: Figure, extra: number) {
  const at = (name: (typeof BONE_NAMES)[number], step = 0) => new THREE.Vector3(...(shape.joints[BONE_NAMES.indexOf(name) + step] as [number, number, number]));
  const band = (bone: Bone, along: number, radius: number, length: number, color: string) => {
    const limb = at(bone, 1).sub(at(bone));
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 14, 1, true),
      new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide }));
    mesh.position.copy(limb).multiplyScalar(along);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), limb.normalize());
    person.bones[bone].add(mesh);
  };
  if (extra === 2 || extra === 5) { band('foreL', 0.88, 0.033, 0.045, '#f4f4f0'); band('foreR', 0.88, 0.033, 0.045, '#f4f4f0'); }
  if (extra === 3) band('armL', 0.62, 0.056, 0.065, '#f2b705');
  if (extra === 4) { band('shinL', 0.86, 0.047, 0.05, '#f4f4f0'); band('shinR', 0.86, 0.047, 0.05, '#f4f4f0'); }
}

/** Mark a body with one fall or slide, or with what it had already picked up. */
export function dirty(man: Person, store: Float32Array | undefined, how?: 'fall' | 'slide'): Float32Array {
  const g = (man.root.children[0] as THREE.SkinnedMesh).geometry, at = g.getAttribute('dirt') as THREE.BufferAttribute;
  const amount = at.array as Float32Array;
  if (store && store.length === amount.length) amount.set(store); else amount.fill(0);
  if (how) soil(amount, g.getAttribute('position').array, man.root.userData.region, how, man.bones.thighL.position.x < 0 ? -1 : 1);
  at.needsUpdate = true;
  man.root.userData.soiled?.(amount, g.getAttribute('position').array);
  return amount.slice();
}

/** Face shape, hairstyle and what is printed on the shirt, for players seen up close. */
function dressHead(person: Person, p: Parts, shape: Figure, look: Look) {
  const head = shape.joints[BONE_NAMES.indexOf('head')];
  const [wide, tall] = [[1, 1], [1.07, 0.97], [0.95, 1.07], [1.1, 1], [0.92, 1.02]][look.face ?? 0] ?? [1, 1];
  const full = p.athlete; // its faces are modelled, not stretched
  if (full) {
    for (const e of full.eyes) {
      const ball = eyeball(e.radius);
      ball.position.set(e.at[0]! - head[0]!, e.at[1]! - head[1]!, e.at[2]! - head[2]!);
      person.bones.head.add(ball);
    }
    if (look.extra === 1 || look.extra === 5) person.bones.head.add(headband(p, head, full.eyes[0]!.at[1]!, look.style));
  } else if (FACES[look.face ?? 0]) person.bones.head.scale.set(wide, tall, (wide + 1) / 2);
  if (look.number && !full) {
    if (look.style === 'Coils') person.bones.head.scale.set(1.14, 1.11, 1.1);
    else if (look.face === 4) person.bones.head.scale.set(1.02, 1.05, 1.02);
  }
  const scalp: THREE.Vector3[] = [], back = { y: person.chestAt.y + 0.08, z: 0 };
  for (let i = 0; i < p.region.length; i++) {
    const x = p.position.getX(i), y = p.position.getY(i), z = p.position.getZ(i);
    if ((full ? full.hair[i * 4]! > 230 : p.region[i] === 5) && y > head[1]! + 0.06) scalp.push(new THREE.Vector3(x - head[0], y - head[1], z - head[2]));
    if (p.region[i] === 1 && Math.abs(x) < 0.09 && Math.abs(y - back.y) < 0.09) back.z = Math.min(back.z, z);
  }
  // on the full figure, cropped and rounded styles grow out of the scalp; locs and braids keep their ropes
  const grown = full && look.style && scalpHair(full, look.style, head, look.hair ?? '#140d09');
  if (grown) person.bones.head.add(grown);
  const hair = look.style && (!full || ['Dreadlocks', 'Braids', 'Tied locs'].includes(look.style)) && hairStyle(look.style, scalp);
  if (hair) {
    const mesh = new THREE.Mesh(hair, new THREE.MeshStandardMaterial({ color: look.hair ?? '#140d09', roughness: 0.95 }));
    mesh.castShadow = true;
    person.bones.head.add(mesh);
  }
  if (look.number && look.team && !look.bib) print(person, lettering(look.name ?? '', look.number, look.shirt), 0.25, 0.25, 0, back.y + 0.015, back.z - 0.012, true);
  if (look.team && !look.bib) {
    // over the heart: find how far forward the cloth is just there
    const x = (person.bones.armL.position.x < 0 ? -1 : 1) * 0.072, y = shape.joints[BONE_NAMES.indexOf('armL')]![1]! - 0.045;
    let front = -1;
    for (let i = 0; i < p.region.length; i++)
      if (p.region[i] === 1 && Math.abs(p.position.getX(i) - x) < 0.035 && Math.abs(p.position.getY(i) - y) < 0.035) front = Math.max(front, p.position.getZ(i));
    if (front > -1) print(person, badge(look.team, look.shirt, look.trim ?? '#ffffff'), 0.072, 0.072, x, y, front + 0.008);
  }
}

/** A sweat band round the head, just under the hairline. */
function headband(p: Parts, head: number[], eyes: number, style?: string) {
  // wrapped to the skull itself: across the forehead in front and a little lower behind, over whatever hair is there
  const STEPS = 48, HALF = 0.012, lift = ({ Afro: 0.022, Coils: 0.01, 'Short twists': 0.009, 'High top': 0.008 } as Record<string, number>)[style ?? ''] ?? 0.003;
  const height = (angle: number) => eyes + 0.05 - 0.012 * (1 - Math.cos(angle));
  const points: [number, number][] = [];
  for (let i = 0; i < p.region.length; i++) {
    const x = p.position.getX(i) - head[0]!, y = p.position.getY(i);
    if (Math.abs(x) < 0.12 && Math.abs(y - eyes - 0.04) < 0.045) points.push([x, i]);
  }
  const ys = points.map(([, i]) => p.position.getY(i)), zs = points.map(([, i]) => p.position.getZ(i) - head[2]!);
  const mid = (Math.max(...zs) + Math.min(...zs)) / 2;
  const radius = Array.from({ length: STEPS }, () => 0);
  points.forEach(([x], n) => {
    const z = zs[n]! - mid, angle = Math.atan2(x, z);
    if (Math.abs(ys[n]! - height(angle)) > HALF) return;
    const at = (Math.round((angle / (2 * Math.PI)) * STEPS) + STEPS) % STEPS;
    radius[at] = Math.max(radius[at]!, Math.hypot(x, z));
  });
  // a gap between points takes its neighbours' size
  for (let pass = 0; pass < STEPS && radius.some((r) => !r); pass++) radius.forEach((r, k) => { if (!r) radius[k] = Math.max(radius[(k + 1) % STEPS]!, radius[(k + STEPS - 1) % STEPS]!); });
  const position: number[] = [], index: number[] = [];
  for (let k = 0; k <= STEPS; k++) {
    const angle = (k / STEPS) * 2 * Math.PI, r = radius[k % STEPS]! + lift, y = height(angle) - head[1]!;
    for (const side of [-HALF, HALF]) position.push(Math.sin(angle) * r, y + side, Math.cos(angle) * r + mid);
    if (k < STEPS) index.push(k * 2, k * 2 + 2, k * 2 + 1, k * 2 + 1, k * 2 + 2, k * 2 + 3);
  }
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: '#f4f4f0', roughness: 0.9, side: THREE.DoubleSide }));
}

export interface Pose {
  stride?: number; // phase of the run cycle, radians
  stance?: number; // which of a few ways of standing still is his
  run?: number; // 0 standing .. 1 sprinting
  speed?: number; // metres per second; if given it chooses between standing, walking and running
  kick?: number; // 0..1 through a kick, right leg
  slide?: number; // 0..1 into a sliding tackle
  poke?: number; // 0..1 into a standing poke with the right foot
  cheer?: boolean;
  sit?: boolean;
  carry?: boolean; // one hand up to a basin on the head
  clutch?: boolean; // a ball held at the chest in both hands
  t?: number; // clock, for breathing and jumping
  back?: number; // 0..1 running backwards, facing the ball
  side?: number; // -1..1 side-stepping
  stumble?: number; // 0..1 knocked off balance
  fall?: number; // 0..1 through going down and getting up again
  despair?: boolean; // hands on head
  arm?: number; lean?: number; // how this person runs
  ready?: number; // 0..1 on their toes: knees bent, arms loose, watching the ball
  surge?: number; // -1 braking .. 1 driving off
  dribble?: boolean; // ball at feet: lower, arms out for balance
  move?: { clip: Clip; u: number }; // a recorded one-off move, shown in place of all the above
  trap?: number; // 0..1 through taking a ball under control
  high?: boolean; // that ball came in the air: take it on the chest
  head?: number; // 0..1 through a header
  volley?: number; // 0..1 through a volley, right leg
  cut?: number; // 0..1 through a step-over and cut
  flick?: number; // 0..1 through lifting the ball over a man
  feint?: number; // 0..1 through dropping a shoulder one way and going the other
  drag?: number; // 0..1 through dragging the ball back under the sole
  nutmeg?: number; // 0..1 through sliding it between a defender's legs
  barge?: number; // 0..1 through a shoulder challenge
  shield?: boolean; // body between the ball and the defender
}

const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
const q = new THREE.Quaternion(), local = new THREE.Vector3();

/** Set a bone to its rest, then swing forward/back (x) and out (z), in body axes. */
function turn(p: Person, name: Bone, x = 0, z = 0) {
  const b = p.bones[name];
  b.quaternion.setFromAxisAngle(Z, z).multiply(q.setFromAxisAngle(X, x)).multiply(p.rest[name]);
}
/** Bend an elbow about the body's side-to-side axis, whatever the upper arm is doing. */
function bend(p: Person, name: 'foreL' | 'foreR', parent: 'armL' | 'armR', angle: number) {
  local.copy(X).applyQuaternion(q.copy(p.rest[parent]).invert());
  p.bones[name].quaternion.setFromAxisAngle(local, angle).multiply(p.rest[name]);
}

/** The two-handed hold: upper arms a little forward, elbows bent, forearms angled in to meet. */
export const CLUTCH = { lift: -0.1, out: 0.05, bend: -1.7, in: 0.4 };

/** Fold a forearm in across the body, the other way an elbow is posed. */
function fold(p: Person, name: 'foreL' | 'foreR', parent: 'armL' | 'armR', angle: number) {
  local.copy(Z).applyQuaternion(q.copy(p.rest[parent]).invert());
  p.bones[name].quaternion.setFromAxisAngle(local, angle).multiply(p.rest[name]);
}

const Y = new THREE.Vector3(0, 1, 0);
const smooth = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);

// Recorded movement. A frame is 13 limb directions, the pelvis, shoulder twist and hip height.
const SIZE = CLIPS.walk.frames[0].length, ARMS = 6 * 3, ARMS_END = 10 * 3, TWIST = SIZE - 2, HIGH = SIZE - 1;
const frame = () => new Float32Array(SIZE);
const now = frame(), other = frame(), still = frame();
/** The frame at `u` (0..1 through the clip), looping or held at the ends. */
function read(out: Float32Array, name: keyof typeof CLIPS, u: number, loop = true) {
  const f = CLIPS[name].frames, n = f.length, x = loop ? (((u % 1) + 1) % 1) * n : THREE.MathUtils.clamp(u, 0, 1) * (n - 1);
  const i = Math.floor(x) % n, j = loop ? (i + 1) % n : Math.min(n - 1, i + 1), k = x - Math.floor(x);
  for (let c = 0; c < SIZE; c++) out[c] = f[i][c] + (f[j][c] - f[i][c]) * k;
  return out;
}
function mix(out: Float32Array, into: Float32Array, k: number, from = 0, to = SIZE) {
  for (let c = from; c < to; c++) out[c] += (into[c] - out[c]) * k;
}
const gaits = (speed: number) => [smooth(1.6, 3.0, speed), smooth(4, 6, speed)] as const;
/** Metres covered by one full stride at this speed, so the feet keep pace with the ground. */
export function stride(speed: number) {
  const [j, r] = gaits(speed);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(CLIPS.walk.stride, CLIPS.jog.stride, j), CLIPS.run.stride * 1.08, r);
}

const to = new THREE.Vector3(), from = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), face = new THREE.Vector3();
const basis = new THREE.Matrix4(), inverse = new THREE.Quaternion();
const world = { pelvis: new THREE.Quaternion(), spine: new THREE.Quaternion(), chest: new THREE.Quaternion(), upper: new THREE.Quaternion() };
/** Turn a bone so that it points along the recorded direction, whatever its parent is doing. */
function aim(p: Person, name: Bone, child: Bone | null, f: Float32Array, i: number, parent: THREE.Quaternion, out?: THREE.Quaternion) {
  if (child) from.copy(p.bones[child].position).normalize(); else from.set(0, -0.45, 1).normalize();
  to.set(f[i * 3], f[i * 3 + 1], f[i * 3 + 2]).normalize().applyQuaternion(inverse.copy(parent).invert());
  p.bones[name].quaternion.setFromUnitVectors(from, to);
  out?.copy(parent).multiply(p.bones[name].quaternion);
}
/** `over`: the body turns right over, so the back is measured from the hips and not from upright. */
function apply(p: Person, f: Float32Array, over = false) {
  side.set(f[39], f[40], f[41]).normalize(); up.set(f[42], f[43], f[44]).normalize();
  face.crossVectors(side, up).normalize(); side.crossVectors(up, face);
  p.bones.pelvis.quaternion.setFromRotationMatrix(basis.makeBasis(side, up, face));
  world.pelvis.copy(p.bones.pelvis.quaternion);
  for (const [s, at] of [['L', 0], ['R', 3]] as const) {
    aim(p, `thigh${s}`, `shin${s}`, f, at, world.pelvis, world.upper);
    aim(p, `shin${s}`, `foot${s}`, f, at + 1, world.upper, world.spine);
    aim(p, `foot${s}`, null, f, at + 2, world.spine);
  }
  // the back: how far it leans from upright, plus the turn of the shoulders
  for (const [name, i, parent] of [['spine', 10, 'pelvis'], ['chest', 11, 'spine']] as const) {
    to.set(f[i * 3], f[i * 3 + 1], f[i * 3 + 2]).normalize();
    const turned = name === 'chest' ? f[TWIST] : f[TWIST] / 2;
    if (over) world[name].copy(world.pelvis).multiply(q.setFromUnitVectors(Y, to.applyQuaternion(inverse.copy(world.pelvis).invert()))).multiply(q.setFromAxisAngle(Y, turned));
    else world[name].setFromUnitVectors(Y, to).multiply(q.setFromAxisAngle(Y, Math.atan2(side.x, side.z) - Math.PI / 2 + turned));
    p.bones[name].quaternion.copy(world[parent]).invert().multiply(world[name]);
  }
  p.bones.neck.quaternion.identity();
  to.set(f[36], f[37], f[38]).normalize();
  q.setFromUnitVectors(Y, to).slerp(world.chest, over ? 1 : 0.6);
  p.bones.head.quaternion.copy(world.chest).invert().multiply(q);
  for (const [s, at] of [['L', 6], ['R', 8]] as const) {
    aim(p, `arm${s}`, `fore${s}`, f, at, world.chest, world.upper);
    aim(p, `fore${s}`, `hand${s}`, f, at + 1, world.upper);
    p.bones[`hand${s}`].quaternion.identity();
  }
}
/** Lean a bone a little further, on top of the recorded movement. */
function nudge(p: Person, name: Bone, x: number, z = 0) {
  p.bones[name].quaternion.premultiply(q.setFromAxisAngle(X, x)).premultiply(q.setFromAxisAngle(Z, z));
}
const point = new THREE.Vector3();
/** How far below the pelvis an ankle is. */
function drop(p: Person, s: 'L' | 'R') {
  const { pelvis } = p.bones, thigh = p.bones[`thigh${s}`], shin = p.bones[`shin${s}`];
  let y = point.copy(thigh.position).applyQuaternion(pelvis.quaternion).y;
  inverse.copy(pelvis.quaternion).multiply(thigh.quaternion);
  y += point.copy(shin.position).applyQuaternion(inverse).y;
  inverse.multiply(shin.quaternion);
  return -(y + point.copy(p.bones[`foot${s}`].position).applyQuaternion(inverse).y);
}

const moved: Bone[] = ['thighL', 'thighR', 'shinL', 'shinR', 'armL', 'armR', 'chest'];
const was = moved.map(() => new THREE.Quaternion());
/** Apply a pose `k` of the way, from however they were moving. */
function blended(p: Person, k: number, set: () => void) {
  moved.forEach((n, i) => was[i].copy(p.bones[n].quaternion));
  set();
  moved.forEach((n, i) => p.bones[n].quaternion.slerpQuaternions(was[i], q.copy(p.bones[n].quaternion), Math.min(1, k)));
}

/** How far round a man turns his head and shoulders to keep his eye on something `angle` off the way he faces. */
export const gazeAt = (angle: number) => {
  const a = Math.atan2(Math.sin(angle), Math.cos(angle));
  return Math.abs(a) > 2.5 ? 0 : THREE.MathUtils.clamp(a, -1.15, 1.15); // behind him: eyes front
};
const round = new THREE.Quaternion();
/** Turn head (and a little of the shoulders) on top of the pose. Call after `pose`, which starts them afresh. */
export function watchFor(p: Person, turned: number, down = 0) {
  p.bones.chest.quaternion.premultiply(round.setFromAxisAngle(Y, turned * 0.3));
  p.bones.head.quaternion.premultiply(round.setFromAxisAngle(Y, turned * 0.7));
  if (down) p.bones.head.quaternion.multiply(round.setFromAxisAngle(X, down));
}

export function pose(p: Person, o: Pose) {
  const cloth = (p.root.children[0] as THREE.SkinnedMesh).morphTargetInfluences;
  if (cloth) {
    const stride = o.stride ?? 0, kick = o.kick ?? 0;
    const phase = o.move ? o.move.u * 2 * Math.PI : stride + kick * Math.PI + (o.t ?? 0) * 1.9;
    const amount = o.move ? .7 : .14 + .86 * Math.min(1, (o.speed ?? (o.run ?? 0) * 6) / 6 + Math.sin(kick * Math.PI));
    cloth[0] = amount * Math.cos(phase);
    cloth[1] = amount * Math.sin(phase);
  }
  if (o.move) {
    apply(p, read(now, o.move.clip, o.move.u, false), true);
    p.bones.pelvis.position.y = now[HIGH];
    if (o.move.clip === 'leap') { // the take's arms hang: throw them up as the hips rise
      const k = smooth(p.hips - 0.2, p.hips + 0.12, now[HIGH]), out = Math.sign(p.bones.armL.position.x) || 1;
      for (const [arm, fore, way] of [['armL', 'foreL', out], ['armR', 'foreR', -out]] as const) {
        const up = q.setFromAxisAngle(Z, way * 2.4).multiply(p.rest[arm]).clone();
        p.bones[arm].quaternion.slerp(up, k);
        p.bones[fore].quaternion.slerp(p.rest[fore], k);
      }
    }
    return;
  }
  const speed = o.speed ?? (o.run ?? 0) * 6, t = o.t ?? 0;
  const move = smooth(0.05, 1.2, speed), [jog, run] = gaits(speed);
  const u = ((o.stride ?? 0) / (Math.PI * 2)) * ((o.back ?? 0) > 0.5 ? -1 : 1), // backwards: the cycle reverses
    aside = Math.abs(o.side ?? 0), breathe = Math.sin(t * 1.9) * 0.015 * (1 - move);
  const low = Math.max((o.ready ?? 0) * (1 - move), o.dribble ? 0.5 : 0), surge = (o.surge ?? 0) * move;
  read(still, 'idle', t / CLIPS.idle.seconds / 2);
  read(now, 'walk', u);
  if (jog) mix(now, read(other, 'jog', u), jog);
  if (run) mix(now, read(other, 'run', u), run);
  mix(now, still, 1 - move);
  if (aside) mix(now, still, aside * 0.65, 0, ARMS); // side-stepping swings less forward
  mix(now, still, THREE.MathUtils.clamp(1 - (o.arm ?? 1), -0.25, 0.4), ARMS, ARMS_END); // everyone swings their own way
  if (o.kick !== undefined) mix(now, read(other, 'kick', o.kick, false), smooth(0.2, 0.45, o.kick) * (1 - smooth(0.8, 1, o.kick)));
  apply(p, now);

  // crouch, side-steps and effort, on top of the recording
  const shift = Math.sin(t * 2.3) * 0.06 * (o.ready ?? 0) * (1 - move);
  for (const [s, i] of [['L', 0], ['R', 1]] as const) {
    const out = (i === 0 ? 1 : -1) * Math.sign(p.bones.thighL.position.x || 1), dip = i === 0 ? shift : -shift;
    nudge(p, `thigh${s}`, -(low * 0.3 + dip), out * (low * 0.09 * (1 - move) + aside * (0.14 + 0.16 * Math.max(0, Math.sin((u + i * 0.5 + 0.1) * Math.PI * 2)))));
    nudge(p, `shin${s}`, low * 0.55 + dip * 2);
    nudge(p, `foot${s}`, -(low * 0.25 + dip));
    nudge(p, `arm${s}`, -low * 0.15, out * (low * 0.18 + aside * 0.1));
  }
  nudge(p, 'spine', (0.05 * run * (o.lean ?? 1)) * (1 - (o.back ?? 0) * 1.4) + aside * 0.08 + breathe + low * 0.18 + surge * (surge > 0 ? 0.18 : 0.24));
  if (p.bones.footL.children.length) nudge(p, 'head', -.06);
  nudge(p, 'head', -low * 0.1 + (o.dribble ? 0.22 : 0)); // eyes on the ball

  // nobody stands like the next man: arms held out, one knee eased, chin up or down
  const stance = (o.stance ?? 0) % 4, rest = (1 - move) * (1 - low);
  if (stance && rest > 0) {
    const side = stance === 2 ? 'R' : 'L', way = Math.sign(p.bones.thighL.position.x || 1);
    nudge(p, `thigh${side}`, -0.12 * rest); nudge(p, `shin${side}`, 0.24 * rest);
    nudge(p, 'armL', 0, way * [0, 0.2, 0.06, 0.13][stance]! * rest);
    nudge(p, 'armR', 0, -way * [0, 0.08, 0.18, 0.13][stance]! * rest);
    nudge(p, 'head', [0, -0.09, 0.1, 0.03][stance]! * rest);
  }

  // the lower foot stays on the ground; a runner also leaves it briefly
  const reach = Math.max(drop(p, 'L'), drop(p, 'R'));
  const ankle = p.hips + p.bones.thighL.position.y + p.bones.shinL.position.y + p.bones.footL.position.y;
  let hipY = ankle + reach + THREE.MathUtils.clamp(now[HIGH] - reach, 0, 0.1) * jog;

  if (o.slide) {
    blended(p, o.slide, () => {
      // lead leg out along the ground, the other folded flat beside it
      const out = Math.sign(p.bones.thighL.position.x) || 1;
      turn(p, 'thighR', -0.8); turn(p, 'shinR', 0.1); turn(p, 'thighL', -0.55, out * 1.15); turn(p, 'shinL', 2.1);
      turn(p, 'armL', 0.3, 1.25); turn(p, 'armR', 0.3, -1.25); turn(p, 'chest', 0.35);
    });
    hipY -= 0.42 * o.slide;
  }
  if (o.poke) {
    blended(p, o.poke, () => {
      turn(p, 'thighR', -0.95); turn(p, 'shinR', 0.12); turn(p, 'thighL', 0.1); turn(p, 'shinL', 0.55);
      turn(p, 'armL', -0.2, 0.55); turn(p, 'armR', 0.4, -0.55); turn(p, 'chest', 0.12);
    });
    hipY -= 0.1 * o.poke;
  }
  if (o.trap !== undefined) {
    // out to meet the ball, then drawn back with it
    const k = Math.sin(Math.min(1, o.trap) * Math.PI), out = Math.sign(p.bones.armL.position.x) || 1;
    turn(p, 'armL', 0.1, out * (0.35 + 0.6 * k)); turn(p, 'armR', 0.1, -out * (0.35 + 0.6 * k));
    if (o.high) { nudge(p, 'spine', -0.4 * k); nudge(p, 'head', 0.3 * k); }
    else {
      nudge(p, 'thighR', -0.55 * k, -out * 0.2 * k); nudge(p, 'shinR', 0.5 * k); nudge(p, 'footR', -0.25 * k);
      nudge(p, 'spine', 0.18 * k); nudge(p, 'head', 0.3 * k);
    }
  }
  if (o.stumble) {
    const out = Math.sign(p.bones.armL.position.x) || 1, k = Math.sin(Math.min(1, o.stumble) * Math.PI);
    turn(p, 'armL', -0.4 * k, out * 1.3 * k); turn(p, 'armR', 0.5 * k, -out * 1.1 * k);
    turn(p, 'chest', 0.4 * k, 0.25 * k); hipY -= 0.08 * k;
  }
  if (o.fall !== undefined) {
    // down fast, lie a moment, push up again; the whole body tips from the root
    const down = o.fall < 0.25 ? o.fall / 0.25 : o.fall < 0.55 ? 1 : 1 - (o.fall - 0.55) / 0.45;
    const out = Math.sign(p.bones.armL.position.x) || 1;
    // arms out along the ground past his head; any less than a full reach and the hands prop him up
    turn(p, 'armL', -2.9 * down, out * 0.55 * down); turn(p, 'armR', -2.8 * down, -out * 0.55 * down);
    bend(p, 'foreL', 'armL', -0.12); bend(p, 'foreR', 'armR', -0.12);
    // legs lie straight while he is down (a bent knee would prop the rest of him up), and draw up as he rises
    const rise = o.fall > 0.55 ? down : 0;
    turn(p, 'thighL', -0.2 * rise); turn(p, 'thighR', -0.9 * rise);
    turn(p, 'shinL', 0.4 * rise + 0.06 * down); turn(p, 'shinR', 1.5 * rise + 0.14 * down);
    if (o.fall < 0.55) { turn(p, 'footL', 1.1 * down); turn(p, 'footR', 1.1 * down); } // toes pointed, not dug in
    turn(p, 'chest', -0.45 * down); turn(p, 'neck', -0.4 * down); turn(p, 'head', -0.4 * down); // back arched, chin off the ground
    // tips over about the feet, so the whole length of him lands on the ground and none of it under
    hipY = p.hips;
    p.root.rotation.x = down * 1.55;
    p.root.position.y = down * 0.11;
  }
  // the special moves: each swells and dies away over its own 0..1
  if (o.head !== undefined) {
    const k = Math.sin(Math.min(1, o.head) * Math.PI), snapped = smooth(0.3, 0.55, o.head), out = Math.sign(p.bones.armL.position.x) || 1;
    turn(p, 'armL', -0.3 * k, out * 1.0 * k); turn(p, 'armR', -0.3 * k, -out * 1.0 * k);
    nudge(p, 'spine', (-0.35 + 0.75 * snapped) * k); nudge(p, 'head', (-0.3 + 0.8 * snapped) * k);
    nudge(p, 'shinL', 0.9 * k); nudge(p, 'shinR', 0.6 * k);
  }
  if (o.volley !== undefined) {
    const k = Math.sin(Math.min(1, o.volley) * Math.PI), out = Math.sign(p.bones.armL.position.x) || 1;
    blended(p, k, () => {
      turn(p, 'thighR', -1.55); turn(p, 'shinR', 0.35); turn(p, 'thighL', 0.15); turn(p, 'shinL', 0.35);
      turn(p, 'armL', -0.5, out * 1.25); turn(p, 'armR', 0.5, -out * 0.9); turn(p, 'chest', -0.3);
    });
  }
  if (o.cut !== undefined) {
    const k = Math.sin(Math.min(1, o.cut) * Math.PI), out = Math.sign(p.bones.thighL.position.x) || 1;
    nudge(p, 'thighR', -0.5 * k, -out * 0.55 * k); nudge(p, 'shinR', 0.55 * k);
    nudge(p, 'thighL', 0.1 * k, out * 0.12 * k); nudge(p, 'spine', 0.15 * k, out * 0.3 * k);
    nudge(p, 'armL', -0.2 * k, out * 0.7 * k); nudge(p, 'armR', 0.2 * k, -out * 0.3 * k);
    hipY -= 0.07 * k;
  }
  if (o.flick !== undefined) {
    const k = Math.sin(Math.min(1, o.flick) * Math.PI), out = Math.sign(p.bones.armL.position.x) || 1;
    nudge(p, 'thighR', 0.35 * k); nudge(p, 'shinR', 1.6 * k); nudge(p, 'shinL', 0.5 * k);
    nudge(p, 'armL', -0.3 * k, out * 0.8 * k); nudge(p, 'armR', -0.3 * k, -out * 0.8 * k);
    nudge(p, 'spine', 0.2 * k);
  }
  const arms = Math.sign(p.bones.armL.position.x) || 1;
  if (o.feint !== undefined) { // the shoulder dips one way, then the whole body swings back the other
    const u = Math.min(1, o.feint), k = Math.sin(u * Math.PI), way = u < 0.45 ? 1 : -1;
    nudge(p, 'spine', 0.12 * k, arms * way * 0.5 * k); nudge(p, 'head', 0, arms * way * 0.12 * k);
    nudge(p, 'armL', -0.2 * k, arms * 0.6 * k); nudge(p, 'armR', 0.1 * k, -arms * 0.6 * k);
    nudge(p, 'shinL', 0.35 * k); nudge(p, 'shinR', 0.35 * k);
    hipY -= 0.09 * k;
  }
  if (o.drag !== undefined) { // sole on top of the ball, drawn back
    const u = Math.min(1, o.drag), k = Math.sin(u * Math.PI);
    nudge(p, 'thighR', (-0.8 + 1.1 * u) * k); nudge(p, 'shinR', (0.3 + 0.9 * u) * k); nudge(p, 'footR', -0.3 * k);
    nudge(p, 'spine', 0.12 * k); nudge(p, 'head', 0.2 * k);
    nudge(p, 'armL', 0, arms * 0.55 * k); nudge(p, 'armR', 0, -arms * 0.55 * k);
  }
  if (o.nutmeg !== undefined) { // a short jab with the inside of the boot
    const k = Math.sin(Math.min(1, o.nutmeg) * Math.PI);
    nudge(p, 'thighR', -0.75 * k, -arms * 0.12 * k); nudge(p, 'shinR', 0.15 * k); nudge(p, 'footR', 0.2 * k);
    nudge(p, 'spine', 0.16 * k); nudge(p, 'armL', -0.3 * k, arms * 0.5 * k); nudge(p, 'armR', 0.3 * k, -arms * 0.3 * k);
  }
  if (o.barge !== undefined) { // shoulder in, arm tucked, legs braced
    const k = Math.sin(Math.min(1, o.barge) * Math.PI);
    nudge(p, 'spine', 0.22 * k, -arms * 0.42 * k); nudge(p, 'head', 0.1 * k, arms * 0.15 * k);
    nudge(p, 'armL', 0, -arms * 0.2 * k); nudge(p, 'armR', 0, -arms * 0.55 * k);
    nudge(p, 'thighL', 0, arms * 0.22 * k); nudge(p, 'shinL', 0.4 * k); nudge(p, 'shinR', 0.4 * k);
    hipY -= 0.08 * k;
  }
  if (o.shield) { // low, wide and arms out to feel for them
    nudge(p, 'armL', 0.25, arms * 0.75); nudge(p, 'armR', 0.25, -arms * 0.75);
    nudge(p, 'thighL', -0.2, arms * 0.16); nudge(p, 'thighR', -0.2, -arms * 0.16);
    nudge(p, 'shinL', 0.4); nudge(p, 'shinR', 0.4); nudge(p, 'spine', -0.12); nudge(p, 'head', 0.1);
    hipY -= 0.1;
  }
  if (o.despair) {
    const out = Math.sign(p.bones.armL.position.x) || 1;
    // upper arms up and out, forearms folded in until the hands are on the head
    turn(p, 'armL', 0, out * 2.3); turn(p, 'armR', 0, -out * 2.3);
    fold(p, 'foreL', 'armL', out * 1.9); fold(p, 'foreR', 'armR', -out * 1.9);
    turn(p, 'head', 0.25);
  }
  if (o.cheer) {
    const side = Math.sign(p.bones.armL.position.x) || 1, wave = Math.sin(t * 9) * 0.25;
    turn(p, 'armL', -0.15, side * (2.45 + wave * 0.6)); turn(p, 'armR', -0.15, -side * (2.45 - wave * 0.6));
    bend(p, 'foreL', 'armL', -0.35); bend(p, 'foreR', 'armR', -0.35);
    hipY += Math.abs(Math.sin(t * 7)) * 0.16;
  }
  if (o.sit) {
    turn(p, 'thighL', -1.5, 0.09); turn(p, 'thighR', -1.5, -0.09);
    turn(p, 'shinL', 1.5); turn(p, 'shinR', 1.5);
    turn(p, 'footL'); turn(p, 'footR');
    if (!o.despair) { turn(p, 'armL'); turn(p, 'armR'); bend(p, 'foreL', 'armL', -0.9); bend(p, 'foreR', 'armR', -0.9); }
    hipY = 0.56;
  }
  if (o.clutch) {
    const side = Math.sign(p.bones.armL.position.x) || 1;
    turn(p, 'armL', CLUTCH.lift, side * CLUTCH.out); turn(p, 'armR', CLUTCH.lift, -side * CLUTCH.out);
    bend(p, 'foreL', 'armL', CLUTCH.bend); bend(p, 'foreR', 'armR', CLUTCH.bend);
    for (const [fore, upper, way] of [['foreL', 'armL', -side], ['foreR', 'armR', side]] as const) {
      local.copy(Y).applyQuaternion(q.copy(p.rest[upper]).invert());
      p.bones[fore].quaternion.premultiply(q.setFromAxisAngle(local, way * CLUTCH.in));
    }
  }
  if (o.carry) {
    const side = Math.sign(p.bones.armR.position.x) || -1;
    turn(p, 'armR', 0, side * 2.75); bend(p, 'foreR', 'armR', -0.15);
  }
  p.bones.pelvis.position.y = hipY;
}

/** Bake a posed person into a plain mesh in world space, for onlookers who stand still. */
export function freeze(p: Person): THREE.Mesh {
  p.root.updateMatrixWorld(true);
  const mesh = p.root.children[0] as THREE.SkinnedMesh;
  mesh.skeleton.update();
  const source = mesh.geometry, geometry = new THREE.BufferGeometry();
  const count = source.attributes.position.count, position = new Float32Array(count * 3), v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    v.fromBufferAttribute(source.attributes.position as THREE.BufferAttribute, i);
    mesh.applyBoneTransform(i, v).applyMatrix4(mesh.matrixWorld);
    position.set([v.x, v.y, v.z], i * 3);
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('color', source.attributes.color);
  geometry.setAttribute('kitTrim', source.attributes.kitTrim);
  geometry.setAttribute('bodyKind', source.attributes.bodyKind);
  geometry.setIndex(source.index);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, mesh.material);
}
