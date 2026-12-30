// Instanced clutter, puddle reflection, sunbeams and dust.
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { FIELD, type State } from '../../game/sim';
import { S, wx, wz, paint } from './kit';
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
  const spots = Array.from({ length: n }, make);
  return (at: { x: number; z: number; r: number }[]) => spots.forEach((m, i) => {
    const p = at[i];
    m.visible = !!p; // a spot nobody is using must not sit as a smudge on the centre circle
    if (p) { m.position.set(p.x, 0.02, p.z); m.scale.set(p.r, 1, p.r); }
  });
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

/** Sand kicked up by running feet. */
export function dust(scene: THREE.Scene) {
  const N = 160, pos = new Float32Array(N * 3).fill(-10), life = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const soft = paint(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(214,188,148,.9)'); g.addColorStop(1, 'rgba(214,188,148,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  });
  const points = new THREE.Points(geo, new THREE.PointsMaterial({ map: soft, size: 0.45, transparent: true, opacity: soft ? 0.45 : 0, depthWrite: false }));
  points.frustumCulled = false; scene.add(points);
  let next = 0, wait = 0;
  return (s: State, dt: number) => {
    wait -= dt;
    if (wait <= 0 && s.phase === 'play') {
      wait = 0.07;
      for (const p of s.players) {
        const sliding = p.lunge > 0 && p.slide;
        if (!sliding && Math.hypot(p.vel.x, p.vel.y) < 12) continue;
        for (let k = 0; k < (sliding ? 7 : 1); k++) { // a slide leaves a trail behind the seat
          const back = sliding ? Math.random() * 0.8 : 0;
          pos.set([wx(p.pos.x) - p.face.x * back + (Math.random() - 0.5) * 0.3, 0.12, wz(p.pos.y) - p.face.y * back + (Math.random() - 0.5) * 0.3], next * 3);
          life[next] = 0.5; next = (next + 1) % N;
        }
      }
    }
    for (let i = 0; i < N; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt; pos[i * 3 + 1] += dt * 0.7;
      if (life[i] <= 0) pos[i * 3 + 1] = -10;
    }
    geo.attributes.position.needsUpdate = true;
  };
}
