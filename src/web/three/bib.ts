// A training bib: a thin sleeveless vest over the jersey. It is cut from the shirt's own
// triangles, lifted a little off the cloth, on the same skeleton, so it moves with the player.
import * as THREE from 'three';
import { lettering } from './badges';

export interface BibSpec { color: string; name: string; number: number; backY: number }

/** `shirt` says whether a point is shirt cloth; left out, every point is. */
export function bibGeometry(source: THREE.BufferGeometry, shirt?: (i: number) => boolean) {
  const at = source.getAttribute('position'), normal = source.getAttribute('normal');
  const joints = source.getAttribute('skinIndex'), weights = source.getAttribute('skinWeight'), index = source.index!;
  const near = (i: number) => at.getY(i) > 1.04 && at.getY(i) < 1.62 && Math.abs(at.getX(i)) < 0.24;
  const map = new Map<number, number>(), from: number[] = [], tris: number[] = [];
  for (let t = 0; t < index.count; t += 3) {
    const tri = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
    if (!tri.some(near) || (shirt && !tri.every(shirt))) continue;
    for (const v of tri) {
      if (!map.has(v)) { map.set(v, from.length); from.push(v); }
      tris.push(map.get(v)!);
    }
  }
  const n = from.length, position = new Float32Array(n * 3), rest = new Float32Array(n * 3), norm = new Float32Array(n * 3);
  const skinIndex = new Uint16Array(n * 4), skinWeight = new Float32Array(n * 4);
  from.forEach((v, i) => {
    const p = [at.getX(v), at.getY(v), at.getZ(v)], d = [normal.getX(v), normal.getY(v), normal.getZ(v)];
    for (let k = 0; k < 3; k++) { rest[i * 3 + k] = p[k]!; norm[i * 3 + k] = d[k]!; position[i * 3 + k] = p[k]! + d[k]! * 0.014; }
    skinIndex.set([joints.getX(v), joints.getY(v), joints.getZ(v), joints.getW(v)], i * 4);
    skinWeight.set([weights.getX(v), weights.getY(v), weights.getZ(v), weights.getW(v)], i * 4);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('rest', new THREE.BufferAttribute(rest, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
  g.setIndex(tris);
  return g;
}

function material(spec: BibSpec) {
  const number = typeof document === 'undefined' ? null : lettering(spec.name, spec.number, spec.color);
  const m = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.75, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { letters: { value: number }, backY: { value: spec.backY } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 rest; varying vec3 vRest; varying float vFront;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = rest; vFront = normal.z;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest; varying float vFront; uniform sampler2D letters; uniform float backY;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        // how far inside the cut this point is: hem, armholes and neck (a deep V in front)
        float ax = abs(vRest.x);
        float half_ = mix(0.19, 0.122, smoothstep(1.27, 1.37, vRest.y));
        float neck = vFront > 0.0 ? 0.088 * clamp((vRest.y - 1.37) / 0.16, 0.0, 1.0) : 0.078 * step(1.505, vRest.y);
        float inside = min(min(half_ - ax, vRest.y - 1.1), neck > 0.0 ? ax - neck : 1.0);
        if (inside < 0.0) discard;
        diffuseColor.rgb *= inside < 0.012 ? 0.45 : 1.0;` + (number ? `
        { vec2 q = vec2(-vRest.x, vRest.y - backY) / 0.23 + 0.5;
          if (vFront < -0.2 && all(greaterThan(q, vec2(0.0))) && all(lessThan(q, vec2(1.0)))) {
            vec4 ink = texture2D(letters, q); diffuseColor.rgb = mix(diffuseColor.rgb, ink.rgb, ink.a); } }` : ''))
      .replace('#include <opaque_fragment>', 'outgoingLight *= min(1.0, 0.82 / max(0.001, max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b))));\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => `small-poles-bib ${!!number}`;
  return m;
}

/** A bib on a figure, bound to the same bones as the body it covers. */
export function bib(source: THREE.BufferGeometry, body: THREE.SkinnedMesh, spec: BibSpec, shirt?: (i: number) => boolean) {
  const mesh = new THREE.SkinnedMesh(bibGeometry(source, shirt), material(spec));
  mesh.bind(body.skeleton, body.bindMatrix);
  mesh.frustumCulled = false; mesh.receiveShadow = true;
  mesh.userData.bib = true;
  return mesh;
}
