// The player built in Blender (scripts/blender/player.py): a near and a far version on the game's
// own skeleton. Not part of the live game yet: it waits for the owner to have seen him.
import * as THREE from 'three';

interface Part { kind: string; verts: number; tris: number; position: number; normal: number; skinIndex: number; skinWeight: number; index: number; uv?: number; color?: number; morphs?: number[]; sleeves?: { at: number[]; along: number[] }[]; collar?: [number, number] }
export interface Maps { skin: THREE.Texture; normal: THREE.Texture; rough: THREE.Texture }
export interface Kit { shirt: string; trim: string; shorts: string; socks: string; boots: string }

const PLAIN: Record<string, [number, string?]> = { hair: [0.95, '#100b08'], shirt: [0.85], trim: [0.85], shorts: [0.88], socks: [0.9], boots: [0.45], sole: [0.6, '#e8e6e0'] };

/** Build one level of detail, bound to the skeleton the game already moves. */
export function hero(body: THREE.SkinnedMesh, meta: Part[], data: ArrayBuffer, maps: Maps, kit: Kit): THREE.Group {
  const group = new THREE.Group();
  for (const p of meta) {
    const g = new THREE.BufferGeometry(), floats = (at: number, size: number) => new THREE.BufferAttribute(new Float32Array(data, at, p.verts * size), size);
    g.setAttribute('position', floats(p.position, 3)); g.setAttribute('normal', floats(p.normal, 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(data, p.skinIndex, p.verts * 4), 4));
    g.setAttribute('skinWeight', floats(p.skinWeight, 4));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(data, p.index, p.tris * 3), 1));
    if (p.uv !== undefined) g.setAttribute('uv', floats(p.uv, 2));
    if (p.color !== undefined) g.setAttribute('color', floats(p.color, 3));
    if (p.morphs) { g.morphAttributes.position = p.morphs.map((at) => floats(at, 3)); g.morphTargetsRelative = true; }
    let material: THREE.MeshStandardMaterial;
    if (p.kind === 'skin') material = new THREE.MeshStandardMaterial({ map: maps.skin, normalMap: maps.normal, roughnessMap: maps.rough, roughness: 1, emissive: '#4a4a4a', emissiveMap: maps.skin });
    else if (p.kind === 'eyes') material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, emissive: '#111111' });
    else {
      const [rough, fixed] = PLAIN[p.kind]!;
      material = new THREE.MeshStandardMaterial({ color: fixed ?? kit[p.kind as keyof Kit], roughness: rough, side: THREE.DoubleSide });
    }
    if (p.kind === 'shirt') trim(material, p, new THREE.Color(kit.trim));
    const mesh = new THREE.SkinnedMesh(g, material);
    mesh.bind(body.skeleton, body.bindMatrix);
    mesh.castShadow = true; mesh.receiveShadow = p.kind !== 'hair';
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return group;
}

/** Sleeves and collar in the second colour, cut per pixel on the standing figure. */
function trim(material: THREE.MeshStandardMaterial, p: Part, colour: THREE.Color) {
  const [l, r] = p.sleeves!, v = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      atL: { value: v(l!.at) }, alongL: { value: v(l!.along) }, atR: { value: v(r!.at) }, alongR: { value: v(r!.along) },
      collar: { value: new THREE.Vector2(p.collar![0], p.collar![1]) }, second: { value: colour },
    });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vStand;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvStand = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vStand; uniform vec3 atL, alongL, atR, alongR, second; uniform vec2 collar;
        float sleeve(vec3 at, vec3 along){ vec3 d = vStand - at; float t = dot(d, along); return step(0.0, t) * step(length(d - along * t), 0.085); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float round_ = step(collar.x, vStand.y) * step(length(vStand.xz - vec2(0.0, collar.y)), 0.088);
        diffuseColor.rgb = mix(diffuseColor.rgb, second, max(max(sleeve(atL, alongL), sleeve(atR, alongR)), round_));`)
      // white cloth in full sun stops short of the level that blooms
      .replace('#include <opaque_fragment>', 'outgoingLight *= min(1.0, 0.82 / max(0.001, max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b))));\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => 'small-poles-hero-shirt';
}
