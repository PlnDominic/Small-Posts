import * as THREE from 'three';
import { HAIR, type Custom } from './look';
import type { Person } from './people';
import { sculpt, eyeMap } from './portrait';

const HEAD_BONE = 4, NECK_BONE = 3;
export interface Mood { blink: number; shout: number; grin: number; dismay: number; sweat?: number }
export type Heads = Map<string, THREE.BufferGeometry>;

// The texture is shared by the field and close-up versions of every face.
export function loadHeads(): Heads {
  if (!portraitMaterial.map && typeof document !== 'undefined') portraitMaterial.map = eyeMap();
  for (const finish of finishes) finish.map = portraitMaterial.map;
  return new Map();
}

export function addHead(person: Person, heads: Heads, look: Custom): (on: boolean, mood?: Mood) => void {
  const body = person.root.children[0] as THREE.SkinnedMesh, g = body.geometry;
  const full = g.index!, bone = g.getAttribute('skinIndex'), weight = g.getAttribute('skinWeight');
  // everything of the light figure above the top of the neck goes: its jaw would poke through the new one
  const at = g.getAttribute('position'), line = new THREE.Vector3();
  person.root.updateMatrixWorld(true);
  const base = person.root.worldToLocal(body.skeleton.bones[NECK_BONE].getWorldPosition(line)).y;
  const neck = at.clone();
  // Keep the original neck intact and tuck its forward edge behind the new jaw.
  for (let i = 0; i < neck.count; i++) {
    const y = at.getY(i) - base, z = at.getZ(i);
    const taper = THREE.MathUtils.smoothstep(y, .009, .05);
    if (taper > 0) neck.setX(i, at.getX(i) * (1 - .46 * taper));
    if (y > -.02 && z > .084) {
      const amount = THREE.MathUtils.smoothstep(y, -.02, .037);
      neck.setZ(i, THREE.MathUtils.lerp(z, .084, amount));
    }
  }
  const onHead = (v: number) => {
    let w = 0;
    for (let k = 0; k < 4; k++) { const b = bone.getComponent(v, k); if (b === HEAD_BONE || b === NECK_BONE) w += weight.getComponent(v, k); }
    return w > .5 && at.getY(v) > base + .065;
  };
  const rest: number[] = [];
  for (let i = 0; i < full.count; i += 3) {
    const t = [full.getX(i), full.getX(i + 1), full.getX(i + 2)];
    if (!(onHead(t[0]) && onHead(t[1]) && onHead(t[2]))) rest.push(...t);
  }
  const cut = new THREE.BufferAttribute(Uint32Array.from(rest), 1);

  const key = [look.face, look.skin, look.hair, look.beard, look.extra].join('/');
  function geometry(light: boolean) {
    const id = key + (light ? '/field' : '/portrait');
    let shape = heads.get(id);
    if (!shape) {
      shape = sculpt(look, light);
      heads.set(id, shape);
    }
    return shape;
  }
  const field = geometry(true);
  const head = new THREE.Mesh(field, portraitMaterial);
  head.name = 'Portrait';
  head.castShadow = head.receiveShadow = true;
  const style = HAIR[look.hair];
  const hair = person.bones.head.children.find(child => child instanceof THREE.Mesh);
  if (hair && (style === 'Coils' || style === 'Afro' || style === 'Short twists')) hair.visible = false;
  person.bones.head.add(head);
  g.setIndex(cut);
  g.setAttribute('position', neck);
  let detailed = false;
  return (on, mood) => {
    if (on !== detailed) {
      head.geometry = on ? geometry(false) : field;
      head.updateMorphTargets();
      detailed = on;
    }
    if (mood) {
      // the light heads used in play carry no face shapes: only the close-up ones can move
      const weights = head.morphTargetInfluences;
      if (weights) { weights[0] = mood.blink; weights[1] = mood.shout; weights[2] = mood.grin; weights[3] = mood.dismay; }
      head.material = finishes[Math.round((mood.sweat ?? 0) * 10)];
    }
  };
}

const portraitMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72, side: THREE.DoubleSide });

const finishes = Array.from({ length: 11 }, (_, i) => {
  const mat = portraitMaterial.clone();
  mat.roughness -= .032 * i;
  return mat;
});
