// The player built in Blender (scripts/blender/player.py): a near and a far version on the game's
// own skeleton. Not part of the live game yet: it waits for the owner to have seen him.
import * as THREE from 'three';

interface Part { kind: string; verts: number; tris: number; position: number; normal: number; skinIndex: number; skinWeight: number; index: number; uv?: number; color?: number; morphs?: number[]; sleeves?: { at: number[]; along: number[] }[]; print?: { side: number; chest: number; back: number } }
export interface Print { badge: THREE.Texture | null; back: THREE.Texture | null }
export interface Maps { skin: THREE.Texture; normal: THREE.Texture; rough: THREE.Texture }
export interface Kit { shirt: string; trim: string; shorts: string; socks: string; boots: string }

const PLAIN: Record<string, [number, string?]> = { hair: [0.95, '#100b08'], shirt: [0.85], trim: [0.85], shorts: [0.88], socks: [0.9], boots: [0.45], sole: [0.6, '#e8e6e0'] };

/** Build one level of detail, bound to the skeleton the game already moves. */
export function hero(body: THREE.SkinnedMesh, meta: Part[], data: ArrayBuffer, maps: Maps, kit: Kit, print?: Print): THREE.Group {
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
    if (p.kind === 'shirt') shirt(material, p, new THREE.Color(kit.trim), print);
    const mesh = new THREE.SkinnedMesh(g, material);
    mesh.bind(body.skeleton, body.bindMatrix);
    mesh.castShadow = true; mesh.receiveShadow = p.kind !== 'hair';
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return group;
}

/** Sleeves in the second colour, the badge over the heart and the name on the back, all placed
 * per pixel on the standing figure so they lie in the cloth and bend with it. */
function shirt(material: THREE.MeshStandardMaterial, p: Part, colour: THREE.Color, print?: Print) {
  const [l, r] = p.sleeves!, v = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]);
  const at = p.print ?? { side: 1, chest: 1.3, back: 1.25 };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      atL: { value: v(l!.at) }, alongL: { value: v(l!.along) }, atR: { value: v(r!.at) }, alongR: { value: v(r!.along) },
      second: { value: colour }, badge: { value: print?.badge ?? null }, lettering: { value: print?.back ?? null },
      badgeAt: { value: new THREE.Vector2(at.side * 0.07, at.chest) }, backY: { value: at.back },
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
        uniform sampler2D badge, lettering; uniform vec2 badgeAt; uniform float backY;
        float sleeve(vec3 at, vec3 along){ vec3 d = vStand - at; float t = dot(d, along); return step(0.0, t) * step(length(d - along * t), 0.095); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, second, max(sleeve(atL, alongL), sleeve(atR, alongR)));` +
        decal(!!print?.badge, 'badge', '(vStand.xy - badgeAt) / 0.07 + 0.5', 'vFront > 0.2') +
        decal(!!print?.back, 'lettering', 'vec2(-vStand.x, vStand.y - backY) / 0.24 + 0.5', 'vFront < -0.2'))
      // white cloth in full sun stops short of the level that blooms
      .replace('#include <opaque_fragment>', 'outgoingLight *= min(1.0, 0.82 / max(0.001, max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b))));\n#include <opaque_fragment>');
  };
  material.customProgramCacheKey = () => `small-poles-hero-shirt ${!!print?.badge} ${!!print?.back}`;
}
