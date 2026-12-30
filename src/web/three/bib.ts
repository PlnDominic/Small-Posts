// A training bib: a thin sleeveless vest over the jersey. It is cut from the shirt's own
// triangles, lifted a little off the cloth, on the same skeleton, so it moves with the player.
import * as THREE from 'three';
import { lettering } from './badges';

export interface BibSpec { color: string; name: string; number: number; backY: number }

/** `shirt` says whether a point is shirt cloth; left out, every point is. */
export function bibGeometry(source: THREE.BufferGeometry, shirt?: (i: number) => boolean) {
  const at = source.getAttribute('position'), normal = source.getAttribute('normal');
  const joints = source.getAttribute('skinIndex'), weights = source.getAttribute('skinWeight'), index = source.index!;
  const near = (i: number) => at.getY(i) > .97 && at.getY(i) < 1.62 && Math.abs(at.getX(i)) < 0.24;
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
    rest.set(p, i * 3);
    norm.set(d, i * 3);
    // Ease into the shoulders and lift the fabric horizontally near the hem.
    const lift = .006 + .004 * (1 - THREE.MathUtils.smoothstep(p[1], 1.25, 1.48));
    position.set([p[0] + d[0] * lift, p[1] + d[1] * lift * THREE.MathUtils.smoothstep(p[1], 1.15, 1.4), p[2] + d[2] * lift], i * 3);
    skinIndex.set([joints.getX(v), joints.getY(v), joints.getZ(v), joints.getW(v)], i * 4);
    skinWeight.set([weights.getX(v), weights.getY(v), weights.getZ(v), weights.getW(v)], i * 4);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('rest', new THREE.BufferAttribute(rest, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
  // Keep the two layers together when folds move across the waist.
  if (source.morphAttributes.position) {
    g.morphTargetsRelative = source.morphTargetsRelative;
    g.morphAttributes.position = source.morphAttributes.position.map(move => {
      const target = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
      from.forEach((v, i) => target.setXYZ(i, move.getX(v), move.getY(v), move.getZ(v)));
      return target;
    });
  }
  g.setIndex(tris);
  return g;
}

function material(spec: BibSpec) {
  const number = !spec.number || typeof document === 'undefined' ? null : lettering(spec.name, spec.number, spec.color);
  const m = new THREE.MeshStandardMaterial({ color: spec.color, roughness: 0.62, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { letters: { value: number }, backY: { value: spec.backY } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 rest; varying vec3 vRest; varying float vFront;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = rest; vFront = normal.z;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest; varying float vFront; uniform sampler2D letters; uniform float backY;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        // Cut in bind space so trim and elastic follow the skinned fabric.
        float x = abs(vRest.x), y = vRest.y;
        float centre = mix(.042, .027, smoothstep(1.14, 1.35, y));
        float depth = abs(vRest.z - centre);
        float rise = smoothstep(1.22, 1.40, y);
        float shoulder = .155 + .012 * smoothstep(1.39, 1.51, y);
        float side = mix(depth - .057, shoulder - x, rise);
        float hem = y - 1.027;
        vec2 corner = .022 - vec2(side, hem);
        float outline = .022 - length(max(corner, 0.0)) - min(max(corner.x, corner.y), 0.0);
        float drop = vRest.z > centre ? 1.472 : 1.497;
        float neck = length(vec2(x, max(0.0, 1.566 - y) * (.108 / (1.566 - drop)))) - .108;
        float edge = min(outline, neck);
        float elastic = min(abs(y - 1.122), abs(y - 1.237)) - .015;
        float aa = clamp(fwidth(edge), .0006, .004);
        float panel = smoothstep(.007 - aa, .007 + aa, edge);
        // Fine mesh knit fades at match distance to avoid flicker.
        vec2 weave = vec2(vRest.x + .35 * depth, y) * 215.0;
        float grain = sin(weave.x * 6.283) * sin(weave.y * 6.283);
        float detail = 1.0 - smoothstep(.25, .75, length(fwidth(weave)));
        if (edge < 0.0 && elastic > 0.0) discard;
        diffuseColor.rgb = mix(vec3(.005, .006, .009), diffuseColor.rgb * (1.0 + grain * detail * .14), panel);` + (number ? `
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
  if (mesh.morphTargetInfluences) mesh.morphTargetInfluences = body.morphTargetInfluences;
  mesh.frustumCulled = false; mesh.receiveShadow = true;
  mesh.userData.bib = true;
  return mesh;
}
