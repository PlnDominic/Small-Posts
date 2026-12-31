import * as THREE from 'three';
import { HX, HZ, GW, GD } from './kit';

// A fixed-size bed of sand, 40 samples per metre around the playable area.
// R stores compaction, G loose sand at the rim, BA the surface slope.
const W = 1024, H = 1920;
export function sandBed(material: THREE.MeshStandardMaterial) {
  // 40 samples a metre on the middle pitch; a bigger one spreads the same bed a little thinner
  const density = 40 / Math.max(1, (HX * 2 + 2.8) / 25.6, (HZ * 2 + 3) / 48);
  const data = new Uint8Array(W * H * 4);
  const map = new THREE.DataTexture(data, W, H);
  map.name = 'Boot impressions';
  map.magFilter = map.minFilter = THREE.LinearFilter;
  const neutral = new Uint32Array(data.buffer);
  const littleEndian = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
  const flatSample = littleEndian ? 0x80800000 : 0x00008080;
  let resident = false;
  map.onUpdate = () => { resident = true; };
  const hook = material.onBeforeCompile;
  material.customProgramCacheKey = () => `sand-relief-${GW}-${GD}`;
  material.onBeforeCompile = (shader, renderer) => {
    hook.call(material, shader, renderer);
    shader.uniforms.tracks = { value: map };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D tracks;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 trackUV = (vMapUv - .5) * vec2(${GW.toFixed(3)},${GD.toFixed(3)}) * ${density.toFixed(3)} / vec2(${W}.,${H}.) + .5;
        vec4 bed = texture2D(tracks, trackUV);
        float relief = bed.r - .45 * bed.g;
        diffuseColor.rgb *= 1. - .62 * relief;`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n vec3 untrackedNormal = normal;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 slope = (bed.ba * 2. - 1.) * smoothstep(.0, .12, bed.r + bed.g);
        normal = normalize(mix(normal, untrackedNormal, bed.r * .8) + mat3(viewMatrix) * vec3(slope.x, 0., -slope.y) * .82);`);
  };

  function reset() {
    neutral.fill(flatSample);
    resident = false;
    map.clearUpdateRanges();
    map.needsUpdate = true;
  }
  function press(x: number, z: number, angle: number, pressure: number) {
    const cx = W / 2 + density * x, cy = H / 2 - density * z;
    const c = Math.cos(angle), s = Math.sin(angle);
    const left = Math.max(1, Math.floor(cx) - 9), right = Math.min(W - 2, Math.ceil(cx) + 9);
    const top = Math.max(1, Math.floor(cy) - 9), bottom = Math.min(H - 2, Math.ceil(cy) + 9);
    if (left > right || top > bottom) return;
    for (let j = top; j <= bottom; j++) for (let i = left; i <= right; i++) {
      const u = (i + .5 - cx) / density, v = (cy - j - .5) / density;
      const side = Math.abs(u*c - v*s), along = u*s + v*c;
      const heel = Math.hypot(side / .056, (along + .087) / .071);
      const toe = Math.hypot(side / .074, (along - .047) / .115);
      const d = Math.min(heel, toe);
      if (d > 1.48) continue;
      const k = 4 * (j * W + i);
      const stud = side > .02 && side < .052 && Math.cos(along * 103) > .1;
      const depth = pressure * (stud ? 235 : 155) * THREE.MathUtils.smoothstep(1.12 - d, 0, .45);
      data[k] = Math.min(255, data[k] + depth * (1 - data[k] / 255));
      data[k+1] = Math.max(data[k+1], 200 * pressure * Math.max(0, 1 - Math.abs(d - 1.15) * 3.2)) * (1 - data[k] / 255);
    }
    const height = (k: number) => data[k+1] * .45 - data[k];
    for (let j = top; j <= bottom; j++) {
      for (let i = left; i <= right; i++) {
        const k = 4 * (j * W + i);
        data[k+2] = 128 + .32 * (height(k-4) - height(k+4));
        data[k+3] = 128 + .32 * (height(k-W*4) - height(k+W*4));
      }
      // Upload just the rows touched by this sole. A reset requires a full upload.
      if (resident) map.addUpdateRange(4 * (j * W + left), 4 * (right - left + 1));
    }
    map.needsUpdate = true;
  }
  reset();
  return { press, reset };
}
