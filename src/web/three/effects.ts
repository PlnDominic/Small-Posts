// Instanced clutter, puddle reflection, sunbeams and dust.
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { FIELD, type State } from '../../game/sim';
import { S, wx, wz, paint } from './kit';

const HX = (FIELD.w / 2) * S, HZ = (FIELD.h / 2) * S;
const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

/** Procedural instancing: thousands of small things for a handful of draw calls. */
export function clutter(scene: THREE.Scene) {
  const rand = seeded(23), o = new THREE.Object3D(), colour = new THREE.Color();
  const scatter = (geo: THREE.BufferGeometry, tints: string[], n: number, place: (i: number) => void) => {
    const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.9 }), n);
    for (let i = 0; i < n; i++) {
      o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1);
      place(i); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, colour.set(tints[i % tints.length]));
    }
    m.receiveShadow = true; scene.add(m);
  };
  // pebbles all over the pitch
  scatter(new THREE.DodecahedronGeometry(0.07), ['#8d5531', '#d09a68', '#77503a'], 700, () => {
    o.position.set((rand() - 0.5) * HX * 2.1, 0.02, (rand() - 0.5) * HZ * 2.1); o.rotation.set(rand() * 3, rand() * 3, 0); o.scale.setScalar(0.4 + rand());
  });
  // grass along the walls
  scatter(new THREE.ConeGeometry(0.05, 0.5, 3), ['#5d7a2c', '#7c8f35', '#46662a'], 1100, (i) => {
    const side = i % 3, t = rand();
    const x = side === 0 ? HX + 1.3 + rand() * 0.9 : side === 1 ? -HX - 2.1 - rand() * 0.6 : (t - 0.5) * HX * 2.4;
    const z = side === 2 ? -HZ - 0.5 - rand() * 0.8 : (t - 0.5) * HZ * 2;
    o.position.set(x, 0.18, z); o.rotation.set((rand() - 0.5) * 0.7, rand() * 6, (rand() - 0.5) * 0.7); o.scale.setScalar(0.4 + rand() * 0.9);
  });
  // empty water sachets, caught by the gutter and the walls
  scatter(new THREE.BoxGeometry(0.22, 0.025, 0.14), ['#eef6fa', '#9fd0ee', '#ffffff'], 80, (i) => {
    o.position.set(i % 2 ? HX + 0.6 + rand() * 1.6 : -HX - 0.3 - rand() * 1.4, 0.04, (rand() - 0.5) * HZ * 2); o.rotation.y = rand() * 6;
  });
}

/**
 * Planar reflections: rain water left in the gutter and a puddle off the touchline. A true
 * mirror redraws the whole street, so phones get glossy water that reflects the sky instead.
 */
export function water(scene: THREE.Scene, mirrors: boolean) {
  const reflectors: Reflector[] = [];
  const gloss = new THREE.MeshStandardMaterial({ color: '#5b5143', roughness: 0.06, metalness: 0.85, envMapIntensity: 1.6 });
  const add = (geo: THREE.BufferGeometry, x: number, z: number, y: number) => {
    const still = new THREE.Mesh(geo, gloss);
    still.rotation.x = -Math.PI / 2; still.position.set(x, y - 0.004, z); scene.add(still);
    if (!mirrors) return;
    const r = new Reflector(geo, { color: 0x6c6355, textureWidth: 384, textureHeight: 384, clipBias: 0.003 });
    r.rotation.x = -Math.PI / 2; r.position.set(x, y, z); scene.add(r);
    reflectors.push(r);
  };
  const puddle = new THREE.CircleGeometry(1, 24); puddle.scale(0.9, 1.6, 1);
  add(new THREE.PlaneGeometry(1.25, HZ * 2 + 2), -HX - 1, 0, 0.06);
  add(puddle, HX + 0.3, 7, 0.016);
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
  return (at: { x: number; z: number; r: number }[]) => at.forEach((p, i) => { const m = spots[i]; if (m) { m.position.set(p.x, 0.02, p.z); m.scale.set(p.r, 1, p.r); } });
}

/** Particles: motes of harmattan dust drifting through the light. */
export function motes(scene: THREE.Scene) {
  const rand = seeded(41), N = 260, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) pos.set([(rand() - 0.5) * HX * 2.4, rand() * 5, (rand() - 0.5) * HZ * 2.2], i * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const tex = softDot('rgba(255,232,190,1)', 'rgba(255,232,190,0)');
  const material = new THREE.PointsMaterial({ map: tex, size: 0.09, transparent: true, opacity: tex ? 0.7 : 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const points = new THREE.Points(geo, material);
  points.frustumCulled = false; scene.add(points);
  let t = 0;
  return (dt: number, late: number) => {
    t += dt;
    for (let i = 0; i < N; i++) {
      pos[i * 3] += Math.sin(t * 0.5 + i) * dt * 0.12;
      pos[i * 3 + 1] = (pos[i * 3 + 1] + dt * (0.06 + (i % 5) * 0.02)) % 5;
    }
    geo.attributes.position.needsUpdate = true;
    material.opacity = tex ? 0.7 * (1 - late * 0.7) : 0;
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

/** Sand kicked up by running feet. */
export function dust(scene: THREE.Scene) {
  const N = 160, pos = new Float32Array(N * 3).fill(-10), life = new Float32Array(N);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const soft = paint(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(226,170,115,.9)'); g.addColorStop(1, 'rgba(226,170,115,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  });
  const points = new THREE.Points(geo, new THREE.PointsMaterial({ map: soft, size: 0.8, transparent: true, opacity: soft ? 0.55 : 0, depthWrite: false }));
  points.frustumCulled = false; scene.add(points);
  let next = 0, wait = 0;
  return (s: State, dt: number) => {
    wait -= dt;
    if (wait <= 0 && s.phase === 'play') {
      wait = 0.07;
      for (const p of s.players) {
        if (Math.hypot(p.vel.x, p.vel.y) < 12) continue;
        pos.set([wx(p.pos.x) + (Math.random() - 0.5) * 0.3, 0.12, wz(p.pos.y)], next * 3);
        life[next] = 0.5; next = (next + 1) % N;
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
