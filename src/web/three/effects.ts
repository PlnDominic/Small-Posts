// Instanced clutter, puddle reflection, sunbeams and dust.
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { FIELD } from '../../game/sim';
import { S, paint } from './kit';
import { tuft } from './plants';

const HX = (FIELD.w / 2) * S, HZ = (FIELD.h / 2) * S;
const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

/** Procedural instancing: thousands of small things for a handful of draw calls. */
export function clutter(scene: THREE.Scene) {
  const litter = new THREE.Group(); scene.add(litter);
  const rand = seeded(23), o = new THREE.Object3D(), colour = new THREE.Color();
  const scatter = (geo: THREE.BufferGeometry, tints: string[], n: number, place: (i: number) => void) => {
    const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }), n);
    for (let i = 0; i < n; i++) {
      o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1);
      place(i); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, colour.set(tints[i % tints.length]));
    }
    m.receiveShadow = true; litter.add(m);
  };
  // a few crumbs of stone, mostly toward the edges
  scatter(new THREE.DodecahedronGeometry(0.025), ['#8d6f52', '#c9ab80', '#77604a'], 260, () => {
    const x = (rand() - 0.5) * 2;
    o.position.set(Math.sign(x) * Math.sqrt(Math.abs(x)) * (HX + 1), 0.008, (rand() - 0.5) * HZ * 2.1); o.rotation.set(rand() * 3, rand() * 3, 0); o.scale.setScalar(0.4 + rand());
  });
  // tufts of grass along the gutter, the kerb and the end walls
  scatter(tuft(), ['#6d7f2e', '#8a9140', '#55702a'], 620, (i) => {
    const side = i % 4, t = rand();
    const x = side === 0 ? HX + 1 + rand() * 1.3 : side === 1 ? -HX - 1.05 - rand() * 0.25 : side === 2 ? -HX - 2.55 - rand() * 0.25 : (t - 0.5) * HX * 2.4;
    const z = side === 3 ? (rand() < 0.5 ? -1 : 1) * (HZ + 0.4 + rand() * 0.8) : (t - 0.5) * HZ * 2;
    o.position.set(x, 0, z); o.rotation.y = rand() * 6; o.scale.setScalar(0.6 + rand() * 0.9);
  });
  // empty water sachets, caught by the gutter and the walls
  scatter(new THREE.BoxGeometry(0.22, 0.025, 0.14), ['#eef6fa', '#9fd0ee', '#ffffff'], 80, (i) => {
    o.position.set(i % 2 ? HX + 0.6 + rand() * 1.6 : -HX - 0.4 - rand() * 0.5, 0.04, (rand() - 0.5) * HZ * 2); o.rotation.y = rand() * 6;
  });
  return litter;
}

/**
 * Planar reflections: rain water left in the gutter and a puddle off the touchline. A true
 * mirror redraws the whole street, so phones get glossy water that reflects the sky instead.
 */
export function water(scene: THREE.Scene, mirrors: boolean) {
  const reflectors: Reflector[] = [];
  // water is not a metal: seen from above it shows the dark ground, seen at a slant it turns to mirror (Fresnel)
  const gloss = new THREE.MeshPhysicalMaterial({ color: '#3a3226', roughness: 0.035, metalness: 0, ior: 1.333, envMapIntensity: 2 });
  const base = (Reflector as unknown as { ReflectorShader: { uniforms: object; vertexShader: string; fragmentShader: string } }).ReflectorShader;
  const shader = {
    ...base,
    vertexShader: base.vertexShader.replace('varying vec4 vUv;', 'varying vec4 vUv; varying vec3 vWorld;').replace('vUv = textureMatrix * vec4( position, 1.0 );', 'vUv = textureMatrix * vec4( position, 1.0 ); vWorld = ( modelMatrix * vec4( position, 1.0 ) ).xyz;'),
    fragmentShader: base.fragmentShader.replace('varying vec4 vUv;', 'varying vec4 vUv; varying vec3 vWorld;').replace('gl_FragColor = vec4( blendOverlay( base.rgb, color ), 1.0 );',
      'float slant = 1.0 - clamp( normalize( cameraPosition - vWorld ).y, 0.0, 1.0 ); gl_FragColor = vec4( blendOverlay( base.rgb, color ), 0.06 + 0.94 * pow( slant, 3.0 ) );'),
  };
  const add = (geo: THREE.BufferGeometry, x: number, z: number, y: number) => {
    const still = new THREE.Mesh(geo, gloss);
    still.rotation.x = -Math.PI / 2; still.position.set(x, y - 0.004, z); scene.add(still);
    if (!mirrors) return;
    const r = new Reflector(geo, { color: 0x6c6355, textureWidth: 384, textureHeight: 384, clipBias: 0.003, shader });
    (r.material as THREE.ShaderMaterial).transparent = true;
    r.rotation.x = -Math.PI / 2; r.position.set(x, y, z); scene.add(r);
    reflectors.push(r);
  };
  add(new THREE.PlaneGeometry(0.4, HZ * 2 + 2), -HX - 0.65, 0, 0.05);
  // puddles off the pitch on the camera's side and behind the goals, each its own ragged shape
  const rand = seeded(57);
  const puddle = (x: number, z: number, wide: number, long: number) => {
    const edge = Array.from({ length: 13 }, (_, i) => { const a = (i / 13) * Math.PI * 2, k = 0.65 + rand() * 0.5; return new THREE.Vector2(Math.cos(a) * wide * k, Math.sin(a) * long * k); });
    add(new THREE.ShapeGeometry(new THREE.Shape().splineThru([...edge, edge[0]])), x, z, 0.012);
  };
  puddle(HX + 1.45, -12, 0.55, 1.5); puddle(HX + 1.55, 2, 0.6, 1.1); puddle(HX + 1.35, 13, 0.5, 1.3); puddle(1.4, -HZ - 0.62, 0.9, 0.3);
  return reflectors;
}

const softDot = (inner: string, outer: string) => paint(64, 64, (c) => {
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, inner); g.addColorStop(1, outer);
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
});

/** Ambient occlusion where feet and ball meet the ground, and along the foot of the walls. */
export function contactShadows(scene: THREE.Scene, n: number) {
  const tex = softDot('rgba(40,18,6,.62)', 'rgba(40,18,6,0)');
  const material = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: tex ? 1 : 0, depthWrite: false });
  const geo = new THREE.PlaneGeometry(2, 2); geo.rotateX(-Math.PI / 2);
  const make = () => { const m = new THREE.Mesh(geo, material); m.position.y = 0.02; scene.add(m); return m; };
  for (const [x, z, w, d] of [[-HX - 3.3, 0, 0.55, HZ + 1.5], [0, -HZ - 1.1, HX + 3, 0.55], [0, HZ + 1.1, HX + 3, 0.55]]) { const m = make(); m.position.set(x, 0.022, z); m.scale.set(w, 1, d); }
  // Approximate the solid angle blocked by each body and sole. As the
  // occluder rises its shadow spreads out and loses density.
  const shade = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: tex ? 1 : 0, depthWrite: false });
  const strength = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
  const patch = geo.clone();
  patch.setAttribute('strength', strength);
  shade.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float strength; varying float occlusion;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n occlusion = strength;');
    shader.fragmentShader = 'varying float occlusion;\n' +
      shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.a *= occlusion;');
  };
  const spots = new THREE.InstancedMesh(patch, shade, n);
  spots.name = 'Contact occlusion';
  spots.frustumCulled = false;
  spots.count = 0;
  scene.add(spots);
  const o = new THREE.Object3D();
  return (at: { x: number; z: number; r: number; depth?: number; angle?: number; lift?: number; opacity?: number }[]) => {
    spots.count = at.length;
    at.forEach((p, i) => {
      const spread = 1 + Math.max(0, p.lift ?? 0) / p.r;
      o.position.set(p.x, .012, p.z);
      o.rotation.y = p.angle ?? 0;
      o.scale.set(p.r * Math.sqrt(spread), 1, (p.depth ?? p.r) * Math.sqrt(spread));
      o.updateMatrix();
      spots.setMatrixAt(i, o.matrix);
      strength.setX(i, (p.opacity ?? 1) / (spread * spread));
    });
    spots.instanceMatrix.needsUpdate = strength.needsUpdate = true;
  };
}

/** Volumetric fog, approximated: soft banks of dust haze lying low over the street. */
export function haze(scene: THREE.Scene, n: number) {
  const tex = softDot('rgba(255,224,186,.55)', 'rgba(255,224,186,0)');
  const material = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: tex ? 0.3 : 0, depthWrite: false });
  const rand = seeded(73);
  const banks = Array.from({ length: n }, (_, i) => {
    const s = new THREE.Sprite(material);
    s.position.set(-HX - 6 + rand() * (HX + 4), 0.7 + rand() * 1.3, -HZ - 4 + (i / n) * (HZ * 2 + 8));
    s.scale.set(9 + rand() * 7, 2.6 + rand() * 1.6, 1);
    scene.add(s); return s;
  });
  let t = 0;
  return (dt: number, amount: number, tint: THREE.Color) => {
    t += dt;
    banks.forEach((b, i) => (b.position.z += Math.sin(t * 0.13 + i) * dt * 0.35));
    material.opacity = tex ? amount : 0; material.color.copy(tint);
  };
}

/** Volumetric light: soft shafts of evening sun through the dust. */
export function sunbeams(scene: THREE.Scene) {
  const tex = paint(64, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 64, 0);
    g.addColorStop(0, 'rgba(255,210,140,0)'); g.addColorStop(0.5, 'rgba(255,214,150,1)'); g.addColorStop(1, 'rgba(255,210,140,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 256);
    const fade = c.createLinearGradient(0, 0, 0, 256);
    fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
    c.globalCompositeOperation = 'destination-out'; c.fillStyle = fade; c.fillRect(0, 0, 64, 256);
  });
  const material = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: tex ? 0.11 : 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  for (let i = 0; i < 6; i++) {
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(2 + (i % 3), 20), material);
    beam.position.set(-HX - 3 + (i % 3), 6, -HZ + 4 + i * 7); beam.rotation.set(0.7, Math.PI / 2, 0, 'YXZ');
    scene.add(beam);
  }
  return material;
}

/** Integrate density through a wind-blown sphere at each impact.
 * One draw call, with a bounded number of short rays per pixel. */
export function dust(scene: THREE.Scene) {
  const count = 96, random = seeded(41);
  const geometry = new THREE.InstancedBufferGeometry();
  const plane = new THREE.PlaneGeometry(2, 2);
  geometry.setAttribute('position', plane.attributes.position);
  geometry.setIndex(plane.index);
  const centres = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
  const opacity = new THREE.InstancedBufferAttribute(new Float32Array(count), 1);
  geometry.setAttribute('centre', centres);
  geometry.setAttribute('opacityAt', opacity);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { tint: { value: new THREE.Color() } },
    vertexShader: `
      attribute vec4 centre;
      attribute float opacityAt;
      varying vec2 uvCloud;
      varying float strength;
      varying vec3 seed;
      void main() {
        strength = opacityAt;
        uvCloud = position.xy;
        seed = centre.xyz * 5.;
        vec4 eye = modelViewMatrix * vec4(centre.xyz, 1.);
        eye.xy += position.xy * centre.w;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      varying vec2 uvCloud;
      varying float strength;
      varying vec3 seed;
      uniform vec3 tint;
      void main() {
        float d = 1. - dot(uvCloud, uvCloud);
        if (d <= 0.) discard;
        float h = sqrt(d), mass = 0.;
        for (int i = 0; i < 5; i++) {
          vec3 p = vec3(uvCloud, (.4 * float(i) - .8) * h);
          vec3 eddy = sin(p * 5. + seed + 1.3 * sin(p.yzx * 9.));
          mass += max(0., 1. - dot(p,p) + .19 * (eddy.x + eddy.y + eddy.z));
        }
        gl_FragColor = vec4(tint * (1. + .18 * uvCloud.y), 1. - exp(-strength * h * mass));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const clouds = new THREE.Mesh(geometry, material);
  clouds.name = 'Footfall dust';
  clouds.frustumCulled = clouds.visible = false;
  scene.add(clouds);
  const pool = Array.from({ length: count }, () => ({ x: 0, z: 0, dx: 0, dz: 0, life: 0, power: 0 }));
  let next = 0;
  function emit(x: number, z: number, power: number) {
    const p = pool[next++ % count];
    p.x = x; p.z = z; p.life = 1; p.power = power;
    p.dx = random() * .65 - .13;
    p.dz = random() * .54 - .27;
  }
  function reset() {
    for (const p of pool) p.life = 0;
    clouds.visible = false;
  }
  function update(dt: number, wet: number, night: boolean) {
    material.uniforms.tint.value.set(night ? '#a69884' : '#e2bd8b');
    let n = 0;
    for (const p of pool) {
      if (p.life <= 0) continue;
      p.life -= dt / (.42 + .52 * p.power);
      if (p.life <= 0) continue;
      const age = 1 - p.life;
      const radius = .075 + age * (.21 + .24 * p.power);
      centres.setXYZW(n, p.x + age*p.dx, .055 + age*(.19 + .31*p.power), p.z + age*p.dz, radius);
      opacity.setX(n++, .25 * p.life ** 1.55 * p.power * (1 - wet) ** 2);
    }
    clouds.visible = n > 0;
    geometry.instanceCount = n;
    if (n) centres.needsUpdate = opacity.needsUpdate = true;
  }
  return { emit, update, reset };
}
