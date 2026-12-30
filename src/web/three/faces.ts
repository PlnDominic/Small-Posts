// Closer-to-life heads for replays, celebrations and the squad screen. They are fetched after the
// game has started, so the first load is unchanged, and normal play keeps the light heads.
import * as THREE from 'three';
import { SKIN_TONES, type Custom } from './look';
import type { Person } from './people';
import scene from '../skin/scene.json';

/** Which head goes with each face a player can be given: Oval, Round, Long, Broad, Narrow. */
const BY_FACE = ['yaw', 'kofi', 'ebo', 'kwame', 'kojo'];
const HEAD_BONE = 4, NECK_BONE = 3;

interface Data { skin: THREE.BufferGeometry; eyes: THREE.BufferGeometry; beard: THREE.BufferGeometry | null; teeth: THREE.BufferGeometry; tongue: THREE.BufferGeometry; map: THREE.Texture; tone: string; hair: string; iris: string; centres: THREE.Vector3[] }
export type Heads = Map<string, Data>;

function geometries(buffer: ArrayBuffer) {
  const sizes = new Uint32Array(buffer, 0, 10);
  let at = 40;
  return [0, 1, 2, 3, 4].map((i) => {
    const verts = sizes[i * 2], count = sizes[i * 2 + 1];
    const g = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]] as const) {
      g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(buffer, at, verts * size), size));
      at += verts * size * 4;
    }
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(buffer, at, count), 1));
    at += count * 4;
    // blink, shout, grin, dismay
    g.morphAttributes.position = Array.from({ length: 4 }, () => { const a = new THREE.BufferAttribute(new Float32Array(buffer, at, verts * 3), 3); at += verts * 12; return a; });
    g.morphTargetsRelative = true;
    return count ? g : null;
  });
}

async function one(id: string): Promise<Data> {
  const get = async (file: string) => { const r = await fetch(`/faces/${file}`); if (!r.ok) throw new Error(`no ${file}`); return r.blob(); };
  let blob = await get(`${id}.bin.gz`);
  const start = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (start[0] === 0x1f && start[1] === 0x8b) blob = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).blob();
  const [skin, eyes, beard, teeth, tongue] = geometries(await blob.arrayBuffer());
  if (beard) { // how thick the hair is at each point travels where a painting's place would
    const at = beard.getAttribute('uv'), colour = new Float32Array(at.count * 4).fill(1);
    for (let i = 0; i < at.count; i++) { // several shades and thicknesses, so it reads as hair and not as a stain
      const n = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
      colour.set([0.55 + n * 1.3, 0.55 + n * 1.2, 0.55 + n * 1.1, at.getX(i) * (0.55 + 0.45 * ((n * 7) % 1))], i * 4);
    }
    beard.setAttribute('color', new THREE.BufferAttribute(colour, 4));
  }
  const map = new THREE.Texture(await createImageBitmap(await get(`${id}.jpg`), { imageOrientation: 'flipY' }));
  map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.needsUpdate = true;
  const look = scene.people.find((p) => p.id === id)!;
  // the middle of each eye, from the eyes themselves
  const p = eyes!.getAttribute('position');
  const centres = [-1, 1].map((side) => {
    const box = new THREE.Box3(), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) if (Math.sign(p.getX(i)) === side) box.expandByPoint(v.fromBufferAttribute(p, i));
    return box.getCenter(new THREE.Vector3());
  });
  return { skin: skin!, eyes: eyes!, beard, teeth: teeth!, tongue: tongue!, map, tone: look.tone, hair: look.hair, iris: look.iris, centres };
}

/** How much of each expression a face wears, each 0 to 1. */
export interface Mood { blink: number; shout: number; grin: number; dismay: number }

export async function loadHeads(): Promise<Heads> {
  return new Map(await Promise.all(BY_FACE.map(async (id) => [id, await one(id)] as const)));
}

/** White of the eye, iris and pupil, drawn from where each point sits on the eyeball. */
function eyeMaterial(d: Data) {
  const m = new THREE.MeshStandardMaterial({ color: '#a79d93', roughness: 0.2 });
  const iris = new THREE.Color(d.iris);
  m.onBeforeCompile = (shader) => {
    shader.uniforms.eyeL = { value: d.centres[0] }; shader.uniforms.eyeR = { value: d.centres[1] }; shader.uniforms.iris = { value: iris };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vEye;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEye = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vEye; uniform vec3 eyeL; uniform vec3 eyeR; uniform vec3 iris;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 mid = vEye.x < 0.0 ? eyeL : eyeR;
        float r = length(vEye.xy - mid.xy);
        diffuseColor.rgb = mix(iris, diffuseColor.rgb, smoothstep(0.0056, 0.0064, r));
        diffuseColor.rgb *= 0.08 + 0.92 * smoothstep(0.002, 0.0026, r);`);
  };
  m.customProgramCacheKey = () => 'small-poles-eyes';
  return m;
}

/**
 * Give a figure its close-up head, hidden. Returns the switch between the two: with it on, the
 * light head's triangles are left out and the textured one is shown in their place.
 */
export function addHead(person: Person, heads: Heads, look: Custom): (on: boolean, mood?: Mood) => void {
  const d = heads.get(BY_FACE[look.face] ?? BY_FACE[0])!;
  const body = person.root.children[0] as THREE.SkinnedMesh, g = body.geometry;
  const full = g.index!, bone = g.getAttribute('skinIndex'), weight = g.getAttribute('skinWeight');
  // everything of the light figure above the top of the neck goes: its jaw would poke through the new one
  const at = g.getAttribute('position'), line = new THREE.Vector3();
  person.root.updateMatrixWorld(true);
  const base = person.root.worldToLocal(body.skeleton.bones[NECK_BONE].getWorldPosition(line)).y;
  const onHead = (v: number) => {
    let w = 0;
    for (let k = 0; k < 4; k++) { const b = bone.getComponent(v, k); if (b === HEAD_BONE || b === NECK_BONE) w += weight.getComponent(v, k); }
    return w > 0.5 && at.getY(v) > base + 0.035;
  };
  const rest: number[] = [];
  for (let i = 0; i < full.count; i += 3) {
    const t = [full.getX(i), full.getX(i + 1), full.getX(i + 2)];
    if (!(onHead(t[0]) && onHead(t[1]) && onHead(t[2]))) rest.push(...t);
  }
  const cut = new THREE.BufferAttribute(Uint32Array.from(rest), 1);

  const head = new THREE.Group();
  // the chosen skin tone, as a tint over the painting made for this face's own tone
  const want = new THREE.Color(SKIN_TONES[look.skin]), made = new THREE.Color(d.tone);
  const tint = new THREE.Color().setRGB(Math.min(2, want.r / made.r), Math.min(2, want.g / made.g), Math.min(2, want.b / made.b));
  // a little of its own light, so a face turned from the sun can still be read
  const skin = new THREE.Mesh(d.skin, new THREE.MeshStandardMaterial({ map: d.map, color: tint, roughness: 0.66, emissive: tint.clone().multiplyScalar(0.14), emissiveMap: d.map }));
  const eyes = new THREE.Mesh(d.eyes, eyeMaterial(d));
  head.add(skin, eyes);
  const teeth = new THREE.Mesh(d.teeth, new THREE.MeshStandardMaterial({ color: '#e8e0cf', roughness: 0.3, emissive: '#2a2723' }));
  const tongue = new THREE.Mesh(d.tongue, new THREE.MeshStandardMaterial({ color: '#8a3a38', roughness: 0.45, emissive: '#1c0807' }));
  // behind the teeth, the dark of the throat: without it an open mouth looks through the head
  d.teeth.computeBoundingBox();
  const jaw = d.teeth.boundingBox!, span = jaw.getSize(new THREE.Vector3()), mid = jaw.getCenter(new THREE.Vector3());
  const throat = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), new THREE.MeshBasicMaterial({ color: '#3b0e0e' }));
  throat.scale.set(span.x * 0.8, span.y * 1.15, span.z * 0.55);
  throat.position.set(mid.x, mid.y - span.y * 0.2, mid.z - span.z * 0.34);
  head.add(teeth, tongue, throat);
  const moving = [skin, teeth, tongue];
  if (d.beard) { const beard = new THREE.Mesh(d.beard, new THREE.MeshStandardMaterial({ color: d.hair, roughness: 0.95, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false })); head.add(beard); moving.push(beard); }
  // the hair neither casts nor takes shadow: a surface this close to the skin only speckles it
  skin.castShadow = skin.receiveShadow = eyes.receiveShadow = true;
  head.visible = false;
  const shape = person.bones.head.scale.clone();
  person.bones.head.add(head);
  return (on, mood) => {
    if (on && mood) for (const m of moving) m.morphTargetInfluences!.splice(0, 4, mood.blink, mood.shout, mood.grin, mood.dismay);
    if (on === head.visible) return;
    head.visible = on;
    g.setIndex(on ? cut : full);
    person.bones.head.scale.copy(on ? new THREE.Vector3(1, 1, 1) : shape);
  };
}
